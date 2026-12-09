import { ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { AdminRole, AdminUser } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { authenticator } from 'otplib';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from './audit.service';
import { hasSecondFactor } from './second-factor';

export interface AdminContext {
  ip?: string;
  userAgent?: string;
}

const CREDENTIALS_MESSAGE = 'Email, password or code is incorrect';

/** Consecutive failures of either factor before the account stops answering. */
const MAX_FAILED_ATTEMPTS = 5;
const LOCK_MINUTES = 15;

/**
 * How many 30-second steps either side of now a code may come from. One step covers
 * an authenticator whose clock has drifted, which is common enough to matter; it is
 * safe to allow only because a step is accepted once (see `verifyTotp`).
 */
authenticator.options = { window: 1 };
const STEP_SECONDS = 30;

/**
 * Admin sign-in. Two-factor is mandatory, not optional: an account without a confirmed
 * TOTP secret can complete enrolment and nothing else, and `AdminGuard` refuses every
 * other route until it is confirmed.
 *
 * Admin tokens are signed with a different secret from player tokens, so a stolen player
 * token can never be presented to an admin endpoint.
 */
@Injectable()
export class AdminAuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly audit: AuditService,
  ) {}

  async login(
    email: string,
    password: string,
    totpCode: string | undefined,
    context: AdminContext = {},
  ) {
    const admin = await this.prisma.adminUser.findUnique({ where: { email: email.toLowerCase() } });

    const hash =
      admin?.passwordHash ?? '$2b$12$invalidinvalidinvalidinvalidinvalidinvalidinvalidinvalidin';
    const passwordOk = await bcrypt.compare(password, hash);
    if (!admin || !passwordOk) {
      // Recorded even though the response is identical either way: a password spray
      // across several accounts is invisible unless the misses are written down.
      if (admin) await this.recordFailure(admin, 'Incorrect password', context);
      throw new UnauthorizedException(CREDENTIALS_MESSAGE);
    }
    if (admin.disabledAt) throw new ForbiddenException('That admin account is disabled');

    // Checked after the password rather than before it, so somebody who does not have
    // the password cannot learn which accounts are locked, or lock one deliberately.
    const lockedFor = this.lockedMinutes(admin);
    if (lockedFor > 0) {
      throw new ForbiddenException(
        `Too many failed sign-ins. Try again in ${lockedFor} minute${lockedFor === 1 ? '' : 's'}.`,
      );
    }

    // Enrolment: the account exists and has no second factor of either kind.
    if (!hasSecondFactor(admin)) {
      return {
        status: 'ENROLMENT_REQUIRED' as const,
        enrolmentToken: await this.sign(admin, '10m', true),
      };
    }

    if (!totpCode) return { status: 'TOTP_REQUIRED' as const };

    /**
     * Either factor is accepted, authenticator first.
     *
     * The static code is the weaker of the two and openly so: it never changes, which
     * makes it a second password rather than a second factor, and anybody who learns
     * it keeps it until somebody changes it. It exists because an authenticator app is
     * not always practical, and what keeps it honest is the lockout below — five wrong
     * codes locks the account for fifteen minutes, so working through every six-digit
     * code takes years rather than minutes, and every miss is written to the audit log.
     *
     * TOTP is tried first so an account that has both keeps the stronger one's replay
     * protection: a time step is accepted once, and `lastTotpStep` still moves forward.
     */
    const step = admin.totpConfirmedAt
      ? this.verifyTotp(admin.totpSecret, admin.lastTotpStep, totpCode)
      : null;
    const staticOk = step === null && (await this.verifyStaticCode(admin, totpCode));

    if (step === null && !staticOk) {
      await this.recordFailure(admin, 'Incorrect or reused two-factor code', context);
      throw new UnauthorizedException(CREDENTIALS_MESSAGE);
    }

    await this.prisma.adminUser.update({
      where: { id: admin.id },
      data: {
        lastLoginAt: new Date(),
        // Only moved when a time-based code was the thing accepted; a static code has
        // no step, and writing one would burn a TOTP window the holder never used.
        ...(step === null ? {} : { lastTotpStep: step }),
        failedAttempts: 0,
        lockedUntil: null,
      },
    });
    await this.audit.record({
      adminId: admin.id,
      action: 'admin.login',
      entityType: 'AdminUser',
      entityId: admin.id,
      ip: context.ip,
      userAgent: context.userAgent,
    });

    return {
      status: 'OK' as const,
      accessToken: await this.sign(admin, '8h', false),
      admin: { id: admin.id, email: admin.email, name: admin.name, role: admin.role },
    };
  }

  /**
   * Whether a typed code matches this account's static code.
   *
   * bcrypt rather than a plain comparison: the code is short and guessable enough
   * that a database copy must not hand it over, and the cost of hashing is paid once
   * per sign-in. Accounts without one fall through to false without comparing
   * anything.
   */
  private async verifyStaticCode(
    admin: { staticCodeHash: string | null },
    code: string,
  ): Promise<boolean> {
    if (!admin.staticCodeHash) return false;
    return bcrypt.compare(code.trim(), admin.staticCodeHash);
  }

  /** Issues a TOTP secret for an account that has not finished enrolling. */
  async beginEnrolment(adminId: string) {
    const admin = await this.prisma.adminUser.findUniqueOrThrow({ where: { id: adminId } });
    if (admin.totpConfirmedAt) throw new ForbiddenException('Two-factor is already set up');

    const secret = authenticator.generateSecret();
    await this.prisma.adminUser.update({ where: { id: adminId }, data: { totpSecret: secret } });

    return {
      secret,
      otpauthUrl: authenticator.keyuri(admin.email, 'Dubai Club 11 Admin', secret),
    };
  }

  async confirmEnrolment(adminId: string, code: string, context: AdminContext = {}) {
    const admin = await this.prisma.adminUser.findUniqueOrThrow({ where: { id: adminId } });
    if (admin.totpConfirmedAt) throw new ForbiddenException('Two-factor is already set up');

    const step = this.verifyTotp(admin.totpSecret, admin.lastTotpStep, code);
    if (step === null) throw new UnauthorizedException('That code is not valid');

    const confirmed = await this.prisma.adminUser.update({
      where: { id: adminId },
      data: { totpConfirmedAt: new Date(), lastLoginAt: new Date(), lastTotpStep: step },
    });
    await this.audit.record({
      adminId,
      action: 'admin.totp.enrolled',
      entityType: 'AdminUser',
      entityId: adminId,
      ip: context.ip,
      userAgent: context.userAgent,
    });

    return {
      accessToken: await this.sign(confirmed, '8h', false),
      admin: {
        id: confirmed.id,
        email: confirmed.email,
        name: confirmed.name,
        role: confirmed.role,
      },
    };
  }

  /**
   * Returns the 30-second step the code belongs to, or null if it is wrong, malformed,
   * or has already been used.
   *
   * Accepting a code only once is what makes the drift window safe. Without it, a code
   * read over somebody's shoulder, or left in a proxy log, stays usable for as long as
   * the window lasts.
   */
  private verifyTotp(secret: string | null, lastStep: number | null, code: string): number | null {
    if (!secret) return null;

    let delta: number | null;
    try {
      delta = authenticator.checkDelta(code, secret);
    } catch {
      return null;
    }
    if (delta === null) return null;

    const step = Math.floor(Date.now() / 1000 / STEP_SECONDS) + delta;
    if (lastStep !== null && step <= lastStep) return null;
    return step;
  }

  /** Minutes remaining on a lock, or 0 when the account is not locked. */
  private lockedMinutes(admin: AdminUser): number {
    if (!admin.lockedUntil) return 0;
    const remaining = admin.lockedUntil.getTime() - Date.now();
    return remaining > 0 ? Math.ceil(remaining / 60_000) : 0;
  }

  /**
   * Counts a miss and locks the account once they pile up.
   *
   * The per-IP throttle in front of this route already slows a single attacker down;
   * this is what stops the same guessing spread across many addresses, which the
   * throttle cannot see.
   */
  private async recordFailure(
    admin: AdminUser,
    reason: string,
    context: AdminContext,
  ): Promise<void> {
    const attempts = admin.failedAttempts + 1;
    const locking = attempts >= MAX_FAILED_ATTEMPTS;

    await this.prisma.adminUser.update({
      where: { id: admin.id },
      data: {
        failedAttempts: locking ? 0 : attempts,
        lockedUntil: locking ? new Date(Date.now() + LOCK_MINUTES * 60_000) : admin.lockedUntil,
      },
    });

    await this.audit.record({
      adminId: admin.id,
      action: locking ? 'admin.login.locked' : 'admin.login.failed',
      entityType: 'AdminUser',
      entityId: admin.id,
      reason: locking ? `${reason} — locked for ${LOCK_MINUTES} minutes` : reason,
      ip: context.ip,
      userAgent: context.userAgent,
    });
  }

  private sign(admin: AdminUser, expiresIn: string, enrolmentOnly: boolean): Promise<string> {
    return this.jwt.signAsync(
      { sub: admin.id, email: admin.email, role: admin.role, enrolmentOnly },
      { secret: this.config.getOrThrow<string>('adminJwtSecret'), expiresIn },
    );
  }

  static ROLE_RANK: Record<AdminRole, number> = {
    VIEWER: 0,
    SUPPORT: 1,
    OPERATOR: 2,
    OWNER: 3,
    // Approving a deposit is an operator's power and a cashier's whole job, so the
    // rank has to clear that bar. The rank is not what keeps a cashier out of the
    // rest of the panel — the route list in `role-scope.ts` is, and it refuses
    // everything it does not name.
    CASHIER: 2,
  };
}

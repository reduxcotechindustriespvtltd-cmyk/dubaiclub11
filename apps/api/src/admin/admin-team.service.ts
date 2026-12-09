import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AdminRole } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { randomBytes } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService, type AuditContext } from './audit.service';

/** What the team list shows. Secrets and hashes are not in it. */
const LIST_FIELDS = {
  id: true,
  email: true,
  name: true,
  role: true,
  totpConfirmedAt: true,
  disabledAt: true,
  lastLoginAt: true,
  lockedUntil: true,
  createdAt: true,
} as const;

/**
 * Managing the people who can sign in to the admin panel.
 *
 * Everything here is OWNER-only and audited with before/after. Three rules hold
 * throughout, and each exists because breaking it leaves nobody able to fix it:
 *
 *  - the last enabled OWNER cannot be disabled or demoted;
 *  - nobody can disable or demote themselves;
 *  - any change that alters what an account may do ends that account's sessions,
 *    so a demotion or a password change takes effect now rather than in eight hours.
 */
@Injectable()
export class AdminTeamService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly config: ConfigService,
  ) {}

  list() {
    return this.prisma.adminUser.findMany({
      select: LIST_FIELDS,
      orderBy: [{ disabledAt: 'asc' }, { createdAt: 'asc' }],
    });
  }

  /**
   * Creates an account and returns a one-time password for it.
   *
   * The password is shown to the owner once and never stored in readable form; the
   * new admin sets up their own authenticator on first sign-in, and cannot reach
   * anything until they have.
   */
  async invite(input: { email: string; name: string; role: AdminRole }, context: AuditContext) {
    const email = input.email.toLowerCase();
    const existing = await this.prisma.adminUser.findUnique({ where: { email } });
    if (existing) throw new BadRequestException('An admin with that email already exists');

    // 18 random bytes in base64url: long enough that it does not need a complexity
    // rule, and it is replaced by the holder's own password on first sign-in anyway.
    const temporaryPassword = randomBytes(18).toString('base64url');
    const created = await this.prisma.adminUser.create({
      data: {
        email,
        name: input.name,
        role: input.role,
        passwordHash: await bcrypt.hash(
          temporaryPassword,
          this.config.get<number>('bcryptRounds') ?? 12,
        ),
      },
      select: LIST_FIELDS,
    });

    await this.audit.record({
      ...context,
      action: 'admin.team.invited',
      entityType: 'AdminUser',
      entityId: created.id,
      after: { email: created.email, name: created.name, role: created.role },
    });

    return { admin: created, temporaryPassword };
  }

  async setRole(id: string, role: AdminRole, reason: string, context: AuditContext) {
    const admin = await this.find(id);
    if (admin.role === role) return admin;

    this.refuseSelf(id, context, 'change your own role');
    if (admin.role === AdminRole.OWNER) await this.refuseLastOwner(id, 'demote');

    const updated = await this.prisma.adminUser.update({
      where: { id },
      data: { role, sessionsValidFrom: new Date() },
      select: LIST_FIELDS,
    });

    await this.audit.record({
      ...context,
      action: 'admin.team.role',
      entityType: 'AdminUser',
      entityId: id,
      before: { role: admin.role },
      after: { role },
      reason,
    });

    return updated;
  }

  async setDisabled(id: string, disabled: boolean, reason: string, context: AuditContext) {
    const admin = await this.find(id);

    if (disabled) {
      this.refuseSelf(id, context, 'disable your own account');
      await this.refuseLastOwner(id, 'disable');
    }

    const updated = await this.prisma.adminUser.update({
      where: { id },
      data: {
        disabledAt: disabled ? new Date() : null,
        // Re-enabling clears the lock too: an account that was locked out and then
        // turned off should not come back still locked.
        failedAttempts: 0,
        lockedUntil: null,
        ...(disabled ? { sessionsValidFrom: new Date() } : {}),
      },
      select: LIST_FIELDS,
    });

    await this.audit.record({
      ...context,
      action: disabled ? 'admin.team.disabled' : 'admin.team.enabled',
      entityType: 'AdminUser',
      entityId: id,
      before: { disabledAt: admin.disabledAt },
      after: { disabledAt: updated.disabledAt },
      reason,
    });

    return updated;
  }

  /** Ends every session this account has open, without changing anything else. */
  async revokeSessions(id: string, reason: string, context: AuditContext) {
    await this.find(id);

    const updated = await this.prisma.adminUser.update({
      where: { id },
      data: { sessionsValidFrom: new Date() },
      select: LIST_FIELDS,
    });

    await this.audit.record({
      ...context,
      action: 'admin.team.sessions.revoked',
      entityType: 'AdminUser',
      entityId: id,
      reason,
    });

    return updated;
  }

  /**
   * Clears a second factor so the holder enrols again — the answer to a lost phone.
   *
   * Their sessions end at the same time, so an attacker who already had one cannot
   * ride it through the re-enrolment.
   */
  /**
   * Issues a new one-time password for somebody else's account.
   *
   * The counterpart to an account whose holder cannot change their own password — a
   * desk account, issued to whoever is on shift. Without this there would be no way
   * to rotate one at all: a password that leaked could only be dealt with by
   * disabling the account and making another, losing its history with it.
   *
   * Shown to the owner once and never stored readably, exactly like an invitation.
   * Every session on the account ends, because the likeliest reason for doing this is
   * that somebody who should not have the old password does.
   */
  async resetPassword(id: string, reason: string, context: AuditContext) {
    const admin = await this.find(id);

    const temporaryPassword = randomBytes(18).toString('base64url');
    const updated = await this.prisma.adminUser.update({
      where: { id },
      data: {
        passwordHash: await bcrypt.hash(
          temporaryPassword,
          this.config.get<number>('bcryptRounds') ?? 12,
        ),
        failedAttempts: 0,
        lockedUntil: null,
        sessionsValidFrom: new Date(),
      },
      select: LIST_FIELDS,
    });

    await this.audit.record({
      ...context,
      action: 'admin.team.password.reset',
      entityType: 'AdminUser',
      entityId: id,
      after: { email: admin.email },
      reason,
    });

    return { admin: updated, temporaryPassword };
  }

  async resetTotp(id: string, reason: string, context: AuditContext) {
    await this.find(id);

    const updated = await this.prisma.adminUser.update({
      where: { id },
      data: {
        totpSecret: null,
        totpConfirmedAt: null,
        lastTotpStep: null,
        failedAttempts: 0,
        lockedUntil: null,
        sessionsValidFrom: new Date(),
      },
      select: LIST_FIELDS,
    });

    await this.audit.record({
      ...context,
      action: 'admin.team.totp.reset',
      entityType: 'AdminUser',
      entityId: id,
      reason,
    });

    return updated;
  }

  /**
   * An admin changing their own password. Every session ends, including the one
   * making the request, so the change is felt immediately rather than whenever the
   * current token happens to expire.
   */
  async changeOwnPassword(
    id: string,
    currentPassword: string,
    newPassword: string,
    context: AuditContext,
  ) {
    const admin = await this.prisma.adminUser.findUniqueOrThrow({ where: { id } });
    if (!(await bcrypt.compare(currentPassword, admin.passwordHash))) {
      throw new UnauthorizedException('That is not your current password');
    }
    if (await bcrypt.compare(newPassword, admin.passwordHash)) {
      throw new BadRequestException('The new password must be different');
    }

    await this.prisma.adminUser.update({
      where: { id },
      data: {
        passwordHash: await bcrypt.hash(newPassword, this.config.get<number>('bcryptRounds') ?? 12),
        sessionsValidFrom: new Date(),
      },
    });

    await this.audit.record({
      ...context,
      action: 'admin.password.changed',
      entityType: 'AdminUser',
      entityId: id,
    });

    return { signedOut: true as const };
  }

  private async find(id: string) {
    const admin = await this.prisma.adminUser.findUnique({ where: { id }, select: LIST_FIELDS });
    if (!admin) throw new NotFoundException('No such admin');
    return admin;
  }

  private refuseSelf(id: string, context: AuditContext, what: string): void {
    if (context.adminId === id) throw new BadRequestException(`You cannot ${what}`);
  }

  /**
   * There has to be somebody left who can undo this. Counting enabled OWNERs rather
   * than all of them means a disabled owner does not quietly satisfy the rule.
   */
  private async refuseLastOwner(id: string, what: string): Promise<void> {
    const owners = await this.prisma.adminUser.count({
      where: { role: AdminRole.OWNER, disabledAt: null, id: { not: id } },
    });
    if (owners === 0) {
      throw new ForbiddenException(
        `This is the last active owner — promote somebody else before you ${what} this account`,
      );
    }
  }
}

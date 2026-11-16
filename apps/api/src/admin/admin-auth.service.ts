import {
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { AdminRole, AdminUser } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { authenticator } from 'otplib';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from './audit.service';

export interface AdminContext {
  ip?: string;
  userAgent?: string;
}

const CREDENTIALS_MESSAGE = 'Email, password or code is incorrect';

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
    if (!admin || !passwordOk) throw new UnauthorizedException(CREDENTIALS_MESSAGE);
    if (admin.disabledAt) throw new ForbiddenException('That admin account is disabled');

    // Enrolment: the account exists but has never confirmed a second factor.
    if (!admin.totpConfirmedAt) {
      return {
        status: 'ENROLMENT_REQUIRED' as const,
        enrolmentToken: await this.sign(admin, '10m', true),
      };
    }

    if (!totpCode) return { status: 'TOTP_REQUIRED' as const };
    if (!this.checkTotp(admin.totpSecret, totpCode)) {
      await this.audit.record({
        adminId: admin.id,
        action: 'admin.login.failed',
        entityType: 'AdminUser',
        entityId: admin.id,
        reason: 'Incorrect two-factor code',
        ip: context.ip,
        userAgent: context.userAgent,
      });
      throw new UnauthorizedException(CREDENTIALS_MESSAGE);
    }

    await this.prisma.adminUser.update({
      where: { id: admin.id },
      data: { lastLoginAt: new Date() },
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

  /** Issues a TOTP secret for an account that has not finished enrolling. */
  async beginEnrolment(adminId: string) {
    const admin = await this.prisma.adminUser.findUniqueOrThrow({ where: { id: adminId } });
    if (admin.totpConfirmedAt) throw new ForbiddenException('Two-factor is already set up');

    const secret = authenticator.generateSecret();
    await this.prisma.adminUser.update({ where: { id: adminId }, data: { totpSecret: secret } });

    return {
      secret,
      otpauthUrl: authenticator.keyuri(admin.email, 'GameZone Admin', secret),
    };
  }

  async confirmEnrolment(adminId: string, code: string, context: AdminContext = {}) {
    const admin = await this.prisma.adminUser.findUniqueOrThrow({ where: { id: adminId } });
    if (admin.totpConfirmedAt) throw new ForbiddenException('Two-factor is already set up');
    if (!this.checkTotp(admin.totpSecret, code)) {
      throw new UnauthorizedException('That code is not valid');
    }

    const confirmed = await this.prisma.adminUser.update({
      where: { id: adminId },
      data: { totpConfirmedAt: new Date(), lastLoginAt: new Date() },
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

  private checkTotp(secret: string | null, code: string): boolean {
    if (!secret) return false;
    try {
      return authenticator.check(code, secret);
    } catch {
      return false;
    }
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
  };
}

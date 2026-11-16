import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  SetMetadata,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { AdminRole } from '@prisma/client';
import { Request } from 'express';
import { PrismaService } from '../prisma/prisma.service';
import { AdminAuthService } from './admin-auth.service';

export const ADMIN_ROLE_KEY = 'adminRole';

/** Minimum role a route needs. Absent means VIEWER is enough. */
export const RequireRole = (role: AdminRole) => SetMetadata(ADMIN_ROLE_KEY, role);

export const ALLOW_ENROLMENT_KEY = 'allowEnrolment';
/** Routes an admin may reach while still setting up two-factor. */
export const AllowDuringEnrolment = () => SetMetadata(ALLOW_ENROLMENT_KEY, true);

export interface AdminRequest extends Request {
  admin: { id: string; email: string; role: AdminRole };
}

@Injectable()
export class AdminGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AdminRequest>();
    const header = request.headers.authorization;
    if (!header?.startsWith('Bearer ')) throw new UnauthorizedException('Sign in to continue');

    let payload: { sub: string; role: AdminRole; enrolmentOnly?: boolean };
    try {
      payload = await this.jwt.verifyAsync(header.slice(7), {
        secret: this.config.getOrThrow<string>('adminJwtSecret'),
      });
    } catch {
      throw new UnauthorizedException('Session expired, please sign in again');
    }

    const admin = await this.prisma.adminUser.findUnique({
      where: { id: payload.sub },
      select: { id: true, email: true, role: true, disabledAt: true, totpConfirmedAt: true },
    });
    if (!admin) throw new UnauthorizedException('Sign in to continue');
    if (admin.disabledAt) throw new ForbiddenException('That admin account is disabled');

    const allowEnrolment = this.reflector.getAllAndOverride<boolean>(ALLOW_ENROLMENT_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    // Two-factor is mandatory: an unconfirmed account can only finish enrolling.
    if (!admin.totpConfirmedAt && !allowEnrolment) {
      throw new ForbiddenException('Set up two-factor authentication to continue');
    }
    if (payload.enrolmentOnly && !allowEnrolment) {
      throw new ForbiddenException('Finish setting up two-factor authentication to continue');
    }

    const required = this.reflector.getAllAndOverride<AdminRole>(ADMIN_ROLE_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (
      required &&
      AdminAuthService.ROLE_RANK[admin.role] < AdminAuthService.ROLE_RANK[required]
    ) {
      throw new ForbiddenException(`This action needs the ${required} role`);
    }

    request.admin = { id: admin.id, email: admin.email, role: admin.role };
    return true;
  }
}

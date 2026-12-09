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
import { mayReach, routeKey } from './role-scope';
import { hasSecondFactor } from './second-factor';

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

    let payload: { sub: string; role: AdminRole; enrolmentOnly?: boolean; iat?: number };
    try {
      payload = await this.jwt.verifyAsync(header.slice(7), {
        secret: this.config.getOrThrow<string>('adminJwtSecret'),
      });
    } catch {
      throw new UnauthorizedException('Session expired, please sign in again');
    }

    const admin = await this.prisma.adminUser.findUnique({
      where: { id: payload.sub },
      select: {
        id: true,
        email: true,
        role: true,
        disabledAt: true,
        totpConfirmedAt: true,
        staticCodeHash: true,
        sessionsValidFrom: true,
      },
    });
    if (!admin) throw new UnauthorizedException('Sign in to continue');
    if (admin.disabledAt) throw new ForbiddenException('That admin account is disabled');

    // A token is only as current as the account it was cut for. Changing a password,
    // changing a role, or signing out everywhere moves this line forward, and every
    // token issued before it stops working — which is the only way to end an admin
    // session before its eight hours are up.
    //
    // Both sides are compared in whole seconds because `iat` has no better resolution.
    // Rounding the cutoff down rather than up matters: a token minted in the same
    // second as the cutoff is kept, so signing in immediately after a password change
    // works. The cost is that revocation takes effect from the following second, which
    // is no help to a token stolen minutes or hours ago.
    const issuedAt = payload.iat ?? 0;
    const validFrom = Math.floor(admin.sessionsValidFrom.getTime() / 1000);
    if (issuedAt < validFrom) {
      throw new UnauthorizedException('That session has been ended, please sign in again');
    }

    const allowEnrolment = this.reflector.getAllAndOverride<boolean>(ALLOW_ENROLMENT_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    // Two-factor is mandatory: an account with neither an authenticator nor a static
    // code can only finish enrolling.
    if (!hasSecondFactor(admin) && !allowEnrolment) {
      throw new ForbiddenException('Set up two-factor authentication to continue');
    }
    if (payload.enrolmentOnly && !allowEnrolment) {
      throw new ForbiddenException('Finish setting up two-factor authentication to continue');
    }

    const required = this.reflector.getAllAndOverride<AdminRole>(ADMIN_ROLE_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (required && AdminAuthService.ROLE_RANK[admin.role] < AdminAuthService.ROLE_RANK[required]) {
      throw new ForbiddenException(`This action needs the ${required} role`);
    }

    // Rank says how senior somebody is; this says what their job is. A role with a
    // scope reaches the routes on its list and nothing else, whatever its rank would
    // otherwise allow — so a route nobody has thought about is closed to it rather
    // than open, which is the direction that fails safely.
    if (!mayReach(admin.role, routeKey(context.getClass(), context.getHandler()))) {
      throw new ForbiddenException('That is not part of what this account can do');
    }

    request.admin = { id: admin.id, email: admin.email, role: admin.role };
    return true;
  }
}

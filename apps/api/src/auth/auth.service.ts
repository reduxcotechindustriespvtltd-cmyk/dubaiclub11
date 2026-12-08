import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { blockedMessage, isBlocked } from '../common/blocked';
import { JwtService } from '@nestjs/jwt';
import { LedgerType, User, UserStatus } from '@prisma/client';
import { COIN_NOTICE } from '@gamezone/shared';
import * as bcrypt from 'bcrypt';
import { createHash, randomBytes } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { EconomyService } from '../common/economy.service';
import { LedgerService } from '../wallet/ledger.service';
import { ChangePasswordDto, LoginDto, RegisterDto } from './dto/auth.dto';

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  refreshExpiresAt: Date;
}

export interface SessionContext {
  ip?: string;
  userAgent?: string;
  deviceFingerprint?: string;
}

/** Shown for both an unknown username and a wrong password, so neither can be probed. */
const CREDENTIALS_MESSAGE = 'Username or password is incorrect';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly ledger: LedgerService,
    private readonly economy: EconomyService,
  ) {}

  async register(
    dto: RegisterDto,
    context: SessionContext = {},
  ): Promise<{ user: User; tokens: TokenPair; notice: string }> {
    if (!dto.acceptedTerms || !dto.confirmedAge) {
      throw new BadRequestException('You must be 18 or older and accept the Terms to play');
    }

    const username = dto.username.toLowerCase();
    const email = dto.email?.toLowerCase();

    const clash = await this.prisma.user.findFirst({
      where: { OR: [{ username }, ...(email ? [{ email }] : [])] },
      select: { username: true, email: true },
    });
    if (clash?.username === username) throw new BadRequestException('That username is taken');
    if (clash) throw new BadRequestException('That email is already registered');

    const referrer = dto.referralCode
      ? await this.prisma.user.findUnique({
          where: { referralCode: dto.referralCode.toUpperCase() },
          select: { id: true, status: true },
        })
      : null;

    const passwordHash = await bcrypt.hash(
      dto.password,
      this.config.get<number>('bcryptRounds', 12),
    );
    const signupBonus = await this.economy.get('signupBonus');
    const referredBonus = await this.economy.get('referredSignupBonus');
    const referralReward = await this.economy.get('referralReward');

    const user = await this.prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          username,
          email: email ?? null,
          passwordHash,
          referralCode: await this.uniqueReferralCode(),
          referredById: referrer && referrer.status === UserStatus.ACTIVE ? referrer.id : null,
          lastSeenIp: context.ip ?? null,
          deviceFingerprint: context.deviceFingerprint ?? null,
        },
      });

      await this.ledger.apply(tx, {
        userId: created.id,
        delta: signupBonus,
        type: LedgerType.SIGNUP_BONUS,
        idempotencyKey: `signup:${created.id}`,
        ref: 'signup',
      });

      if (created.referredById) {
        await this.ledger.apply(tx, {
          userId: created.id,
          delta: referredBonus,
          type: LedgerType.REFERRAL,
          idempotencyKey: `referred:${created.id}`,
          ref: `referredBy:${created.referredById}`,
        });
        await this.ledger.apply(tx, {
          userId: created.referredById,
          delta: referralReward,
          type: LedgerType.REFERRAL,
          idempotencyKey: `referrer:${created.id}`,
          ref: `referred:${created.id}`,
        });
      }

      return tx.user.findUniqueOrThrow({ where: { id: created.id } });
    });

    return { user, tokens: await this.issueTokens(user, context), notice: COIN_NOTICE };
  }

  async login(
    dto: LoginDto,
    context: SessionContext = {},
  ): Promise<{ user: User; tokens: TokenPair }> {
    const user = await this.prisma.user.findUnique({
      where: { username: dto.username.toLowerCase() },
    });

    // Hash against a dummy when the user is unknown so both paths take the same time.
    const hash =
      user?.passwordHash ?? '$2b$12$invalidinvalidinvalidinvalidinvalidinvalidinvalidinvalidin';
    const matches = await bcrypt.compare(dto.password, hash);
    if (!user || !matches) throw new UnauthorizedException(CREDENTIALS_MESSAGE);
    if (isBlocked(user)) {
      throw new ForbiddenException(blockedMessage(user));
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: { lastSeenIp: context.ip ?? user.lastSeenIp },
    });

    return { user, tokens: await this.issueTokens(user, context) };
  }

  /**
   * Rotates a refresh token. The presented token is revoked as it is exchanged, so a
   * stolen copy stops working the moment the real session refreshes.
   *
   * A short grace window matters here. Two tabs, or a reload immediately followed by a
   * navigation, can both present the same cookie before either has stored the replacement.
   * Without the window the second one fails and the player is signed out for no reason.
   * Re-presenting a token that was rotated longer ago is treated as genuine reuse: the
   * whole session family is revoked, because either the token leaked or the client is
   * replaying, and both warrant a fresh sign-in.
   */
  async refresh(
    presented: string,
    context: SessionContext = {},
  ): Promise<{ user: User; tokens: TokenPair }> {
    const tokenHash = AuthService.hashToken(presented);
    const stored = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: { user: true },
    });

    if (!stored || stored.expiresAt < new Date()) {
      throw new UnauthorizedException('Session expired, please sign in again');
    }

    if (stored.revokedAt !== null) {
      const rotatedMsAgo = Date.now() - stored.revokedAt.getTime();
      const withinGrace =
        stored.replacedById !== null && rotatedMsAgo <= AuthService.ROTATION_GRACE_MS;

      if (!withinGrace) {
        // Either a leaked token or a replay. End every session this user has.
        await this.prisma.refreshToken.updateMany({
          where: { userId: stored.userId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
        throw new UnauthorizedException('Session expired, please sign in again');
      }
    }

    if (isBlocked(stored.user)) {
      throw new ForbiddenException(blockedMessage(stored.user));
    }

    const tokens = await this.issueTokens(stored.user, context);

    // Only revoke on the first exchange; a grace-window retry leaves the record alone so
    // the original rotation timestamp keeps the window honest.
    if (stored.revokedAt === null) {
      await this.prisma.refreshToken.update({
        where: { id: stored.id },
        data: {
          revokedAt: new Date(),
          replacedById: AuthService.hashToken(tokens.refreshToken),
        },
      });
    }

    return { user: stored.user, tokens };
  }

  async logout(presented: string | undefined): Promise<void> {
    if (!presented) return;
    await this.prisma.refreshToken.updateMany({
      where: { tokenHash: AuthService.hashToken(presented), revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async changePassword(userId: string, dto: ChangePasswordDto): Promise<void> {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (!(await bcrypt.compare(dto.currentPassword, user.passwordHash))) {
      throw new UnauthorizedException('Current password is incorrect');
    }

    const passwordHash = await bcrypt.hash(
      dto.newPassword,
      this.config.get<number>('bcryptRounds', 12),
    );
    await this.prisma.$transaction([
      this.prisma.user.update({ where: { id: userId }, data: { passwordHash } }),
      // Every other session is signed out when the password changes.
      this.prisma.refreshToken.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);
  }

  private async issueTokens(user: User, context: SessionContext): Promise<TokenPair> {
    const accessToken = await this.jwt.signAsync(
      { sub: user.id, username: user.username },
      {
        secret: this.config.getOrThrow<string>('jwt.accessSecret'),
        expiresIn: this.config.get<string>('jwt.accessTtl', '15m'),
      },
    );

    const refreshToken = randomBytes(48).toString('base64url');
    const days = this.config.get<number>('jwt.refreshTtlDays', 30);
    const refreshExpiresAt = new Date(Date.now() + days * 86_400_000);

    await this.prisma.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash: AuthService.hashToken(refreshToken),
        expiresAt: refreshExpiresAt,
        ip: context.ip ?? null,
        userAgent: context.userAgent ?? null,
      },
    });

    return { accessToken, refreshToken, refreshExpiresAt };
  }

  private async uniqueReferralCode(): Promise<string> {
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    for (let attempt = 0; attempt < 10; attempt += 1) {
      const code = Array.from(
        randomBytes(8),
        (byte) => alphabet[byte % alphabet.length] as string,
      ).join('');
      const taken = await this.prisma.user.findUnique({
        where: { referralCode: code },
        select: { id: true },
      });
      if (!taken) return code;
    }
    throw new Error('Could not allocate a referral code');
  }

  /** How long a just-rotated refresh token still works, for racing clients. */
  static readonly ROTATION_GRACE_MS = 30_000;

  static hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }
}

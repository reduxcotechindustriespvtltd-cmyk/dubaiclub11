import {
  Body,
  Controller,
  HttpCode,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Throttle } from '@nestjs/throttler';
import { COIN_NOTICE } from '@gamezone/shared';
import { Request, Response } from 'express';
import { AuthService, SessionContext, TokenPair } from './auth.service';
import { ChangePasswordDto, LoginDto, RegisterDto } from './dto/auth.dto';
import { Public } from '../common/decorators/public.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { User } from '@prisma/client';

const REFRESH_COOKIE = 'gz_refresh';

@Controller('auth')
@UseGuards(JwtAuthGuard)
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly config: ConfigService,
  ) {}

  @Public()
  @Post('register')
  @Throttle({ default: { limit: 5, ttl: 3_600_000 } })
  async register(@Body() dto: RegisterDto, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const { user, tokens } = await this.auth.register(dto, contextOf(req));
    this.setRefreshCookie(res, tokens);
    return { ...publicUser(user), accessToken: tokens.accessToken, notice: COIN_NOTICE };
  }

  @Public()
  @Post('login')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 900_000 } })
  async login(@Body() dto: LoginDto, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const { user, tokens } = await this.auth.login(dto, contextOf(req));
    this.setRefreshCookie(res, tokens);
    return { ...publicUser(user), accessToken: tokens.accessToken };
  }

  @Public()
  @Post('refresh')
  @HttpCode(200)
  // Unlike login, this guesses nothing: it presents a cookie that is either a live
  // token or not, and a replayed one already revokes the whole family. The limit is
  // only here to cap the cost of a flood, so it has to sit well above honest traffic —
  // every reload, every new tab and every app resume spends one, and a mobile network
  // or an office puts hundreds of players behind a single address. The old 60 per
  // quarter hour was below that, which signed real players out mid-session.
  @Throttle({ default: { limit: 600, ttl: 900_000 } })
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const presented = (req.cookies?.[REFRESH_COOKIE] as string | undefined) ?? '';
    const { user, tokens } = await this.auth.refresh(presented, contextOf(req));
    this.setRefreshCookie(res, tokens);
    return { ...publicUser(user), accessToken: tokens.accessToken };
  }

  @Public()
  @Post('logout')
  @HttpCode(204)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<void> {
    await this.auth.logout(req.cookies?.[REFRESH_COOKIE] as string | undefined);
    res.clearCookie(REFRESH_COOKIE, this.cookieOptions());
  }

  @Post('change-password')
  @HttpCode(204)
  async changePassword(
    @CurrentUser() user: { id: string },
    @Body() dto: ChangePasswordDto,
  ): Promise<void> {
    await this.auth.changePassword(user.id, dto);
  }

  private setRefreshCookie(res: Response, tokens: TokenPair): void {
    res.cookie(REFRESH_COOKIE, tokens.refreshToken, {
      ...this.cookieOptions(),
      expires: tokens.refreshExpiresAt,
    });
  }

  private cookieOptions() {
    return {
      httpOnly: true,
      sameSite: 'lax' as const,
      secure: this.config.get<string>('nodeEnv') === 'production',
      domain: this.config.get<string | undefined>('cookieDomain'),
      path: '/',
    };
  }
}

function contextOf(req: Request): SessionContext {
  return {
    ip: req.ip,
    userAgent: req.get('user-agent') ?? undefined,
    deviceFingerprint: req.get('x-device-id') ?? undefined,
  };
}

function publicUser(user: User) {
  return {
    id: user.id,
    username: user.username,
    displayName: user.displayName,
    avatarUrl: user.avatarUrl,
    balance: user.balance.toString(),
    referralCode: user.referralCode,
    createdAt: user.createdAt.toISOString(),
  };
}

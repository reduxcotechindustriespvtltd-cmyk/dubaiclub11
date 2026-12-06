import { Body, Controller, Get, Param, Post, Req, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { COIN_NOTICE } from '@gamezone/shared';
import { ContentService } from './content.service';
import { CatalogueService } from './catalogue.service';
import { WheelService } from '../wheel/wheel.service';
import { EconomyService } from '../common/economy.service';
import { SupportTicketDto } from './dto/support.dto';
import { Public } from '../common/decorators/public.decorator';
import { PublicCache } from '../common/cache-header.interceptor';
import { JwtAuthGuard, type AuthenticatedRequest } from '../common/guards/jwt-auth.guard';

@Controller('content')
@UseGuards(JwtAuthGuard)
export class ContentController {
  constructor(
    private readonly content: ContentService,
    private readonly catalogue: CatalogueService,
    private readonly wheel: WheelService,
    private readonly economy: EconomyService,
  ) {}

  @Public()
  @PublicCache(60)
  @Get('games')
  games() {
    return this.content.games();
  }

  /// Vendors, games by section, and the recent wins: the whole lobby in one call.
  @Public()
  @PublicCache(15)
  @Get('catalogue')
  catalogueList() {
    return this.catalogue.catalogue();
  }

  @Public()
  @PublicCache(30)
  @Get('banners')
  banners() {
    return this.content.banners();
  }

  @Public()
  @PublicCache(30)
  @Get('announcements')
  announcements() {
    return this.content.announcements();
  }

  @Public()
  @PublicCache(300)
  @Get('faq')
  faq() {
    return this.content.faq();
  }

  /** The reward figures a visitor needs before deciding to sign up. */
  @Public()
  @PublicCache(120)
  @Get('rewards')
  async rewards() {
    const [signup, daily, faucet, faucetBelowBalance, referral, referredSignup] =
      await Promise.all([
        this.economy.get('signupBonus'),
        this.economy.get('dailyReward'),
        this.economy.get('faucetAmount'),
        this.economy.get('faucetBalanceThreshold'),
        this.economy.get('referralReward'),
        this.economy.get('referredSignupBonus'),
      ]);

    return {
      signup: signup.toString(),
      daily: daily.toString(),
      faucet: faucet.toString(),
      faucetBelowBalance: faucetBelowBalance.toString(),
      referral: referral.toString(),
      referredSignup: referredSignup.toString(),
    };
  }

  /**
   * Whether withdrawal requests are being accepted, and the window quoted to a player
   * once one is recorded. Public: a player is entitled to know before filling the form,
   * and a screen that cannot read this must not pretend a request went anywhere.
   */
  @Public()
  @PublicCache(30)
  @Get('withdrawal')
  async withdrawal() {
    const [open, etaMinHours, etaMaxHours] = await Promise.all([
      this.economy.get('withdrawalsOpen'),
      this.economy.get('withdrawalEtaMinHours'),
      this.economy.get('withdrawalEtaMaxHours'),
    ]);

    return { open: open === 1, etaMinHours, etaMaxHours };
  }

  /**
   * The wheel's prizes. Public, because they are what the wheel advertises: a visitor
   * who cannot see what is on it has no reason to want a spin, and the figures are
   * published policy rather than anybody's private data.
   */
  @Public()
  @PublicCache(120)
  @Get('wheel')
  async wheel_() {
    const segments = await this.wheel.segments();
    return {
      segments: segments.map((segment) => ({
        Rupees: segment.Rupees,
        label: segment.label ?? String(segment.Rupees),
      })),
      averagePrize: Math.round(
        segments.reduce(
          (sum, segment) =>
            sum +
            (segment.weight / segments.reduce((total, one) => total + one.weight, 0)) *
              segment.Rupees,
          0,
        ),
      ),
    };
  }

  @Public()
  @PublicCache(3600)
  @Get('notice')
  notice() {
    return { notice: COIN_NOTICE };
  }

  @Public()
  @PublicCache(300)
  @Get('pages/:slug')
  page(@Param('slug') slug: string) {
    return this.content.page(slug);
  }

  @Public()
  @Post('support')
  @Throttle({ default: { limit: 5, ttl: 3_600_000 } })
  support(@Body() dto: SupportTicketDto, @Req() req: AuthenticatedRequest) {
    return this.content.createTicket({ ...dto, userId: req.user?.id });
  }
}

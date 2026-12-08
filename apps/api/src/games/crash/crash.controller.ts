import { ConfigService } from '@nestjs/config';
import { Body, Controller, Get, HttpCode, Param, Post, Query, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { CRASH_BET_WINDOW_SECONDS, DEFAULT_GROWTH_RATE, crashRtp } from '@gamezone/game-math';
import { CrashService } from './crash.service';
import { CrashChainService } from './crash-chain.service';
import { CrashGateway } from './crash.gateway';
import { GameConfigService } from '../game-config.service';
import { CashOutDto, PlaceCrashBetDto } from './dto/crash.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';

@Controller('games/crash')
@UseGuards(JwtAuthGuard)
export class CrashController {
  constructor(
    private readonly crash: CrashService,
    private readonly chain: CrashChainService,
    private readonly gameConfig: GameConfigService,
    private readonly gateway: CrashGateway,
    private readonly config: ConfigService,
  ) {}

  @Public()
  @Get('rules')
  async rules() {
    const limits = await this.gameConfig.betLimits('crash');
    return {
      minBet: limits.minBet.toString(),
      maxBet: limits.maxBet.toString(),
      bettingWindowSeconds: CRASH_BET_WINDOW_SECONDS,
      growthRate: DEFAULT_GROWTH_RATE,
      returnToPlayer: crashRtp(2),
      // Published, because it changes what a player may bet on: no round goes past it,
      // so an auto cash-out above it is refused rather than taken and never paid.
      maxMultiplier: this.config.get<number>('crashMaxMultiplier') ?? 50,
      houseEdge: 'One round in 101 busts instantly at 1.00x. There is no other edge.',
      commitment: await this.chain.commitment(),
    };
  }

  @Public()
  @Get('current')
  async current() {
    const round = await this.crash.currentRound();
    return round ? this.crash.publicRound(round) : null;
  }

  @Public()
  @Get('history')
  history(@Query('take') take?: string) {
    return this.crash.history(take ? Number(take) : undefined);
  }

  // Public: the round's proof belongs to anybody who wants to check it. A signed-in
  // caller additionally gets their own bet's mode and rate attached.
  @Public()
  @Get('verify/:period')
  verify(@Param('period') period: string, @CurrentUser() user?: { id: string }) {
    return this.crash.verify(period, user?.id);
  }

  @Post('bet')
  @HttpCode(200)
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  async bet(@CurrentUser() user: { id: string }, @Body() dto: PlaceCrashBetDto) {
    const result = await this.crash.placeBet({
      userId: user.id,
      period: dto.period,
      amount: BigInt(dto.amount),
      autoCashOut: dto.autoCashOut,
    });
    return { betId: result.bet.id, balance: result.balance.toString() };
  }

  @Post('cashout')
  @HttpCode(200)
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  async cashOut(@CurrentUser() user: { id: string; username: string }, @Body() dto: CashOutDto) {
    const result = await this.crash.cashOut(user.id, dto.period);
    this.gateway.emitCashOut(dto.period, user.username, result.multiplier, '0');
    return { multiplier: result.multiplier };
  }

  @Get('bets/mine')
  mine(@CurrentUser() user: { id: string }, @Query('take') take?: string) {
    return this.crash.myBets(user.id, take ? Number(take) : undefined);
  }
}

import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import {
  DEFAULT_COLOUR_PAYOUTS,
  MODE_SECONDS,
  colourRtp,
  type ColourPick,
} from '@gamezone/game-math';
import { ColourService } from './colour.service';
import { GameConfigService } from '../game-config.service';
import { SLUG_TO_MODE } from './colour.types';
import { PlaceColourBetDto } from './dto/place-bet.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import type { ColourMode as MathMode } from '@gamezone/game-math';

function parseMode(slug: string): MathMode {
  if (!(slug in SLUG_TO_MODE)) throw new BadRequestException('Unknown game mode');
  return slug as MathMode;
}

@Controller('games/colour')
@UseGuards(JwtAuthGuard)
export class ColourController {
  constructor(
    private readonly colour: ColourService,
    private readonly gameConfig: GameConfigService,
  ) {}

  /** The rules screen: multipliers actually in force, and what each one returns. */
  @Public()
  @Get('rules')
  async rules() {
    const payouts = await this.gameConfig.colourPayouts();
    const limits = await this.gameConfig.betLimits('colour');
    const picks: ColourPick[] = [
      'GREEN',
      'RED',
      'VIOLET',
      'BIG',
      'SMALL',
      '0',
      '1',
      '2',
      '3',
      '4',
      '5',
      '6',
      '7',
      '8',
      '9',
    ];

    return {
      payouts,
      defaults: DEFAULT_COLOUR_PAYOUTS,
      minBet: limits.minBet.toString(),
      maxBet: limits.maxBet.toString(),
      modeSeconds: MODE_SECONDS,
      mapping: {
        green: [1, 3, 5, 7, 9],
        red: [0, 2, 4, 6, 8],
        violet: [0, 5],
        small: [0, 1, 2, 3, 4],
        big: [5, 6, 7, 8, 9],
      },
      returnToPlayer: Object.fromEntries(picks.map((pick) => [pick, colourRtp(pick, payouts)])),
    };
  }

  @Public()
  @Get(':mode/current')
  async current(@Param('mode') mode: string) {
    return this.colour.currentRound(SLUG_TO_MODE[parseMode(mode)]);
  }

  @Public()
  @Get(':mode/history')
  async history(@Param('mode') mode: string, @Query('take') take?: string) {
    return this.colour.recentRounds(
      SLUG_TO_MODE[parseMode(mode)],
      take ? Number(take) : undefined,
    );
  }

  @Public()
  @Get('verify/:period')
  async verify(@Param('period') period: string) {
    return this.colour.verify(period);
  }

  @Post(':mode/bet')
  @HttpCode(200)
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  async bet(
    @CurrentUser() user: { id: string },
    @Param('mode') mode: string,
    @Body() dto: PlaceColourBetDto,
  ) {
    const result = await this.colour.placeBet({
      userId: user.id,
      mode: SLUG_TO_MODE[parseMode(mode)],
      period: dto.period,
      pick: dto.pick as ColourPick,
      amount: BigInt(dto.amount),
    });

    return {
      betId: result.bet.id,
      period: dto.period,
      pick: dto.pick,
      amount: dto.amount,
      balance: result.balance.toString(),
    };
  }

  @Get('bets/mine')
  async mine(
    @CurrentUser() user: { id: string },
    @Query('mode') mode?: string,
    @Query('take') take?: string,
  ) {
    return this.colour.myBets(user.id, {
      mode: mode ? SLUG_TO_MODE[parseMode(mode)] : undefined,
      take: take ? Number(take) : undefined,
    });
  }
}

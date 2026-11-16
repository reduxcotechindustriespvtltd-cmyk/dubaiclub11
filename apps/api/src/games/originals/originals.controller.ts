import { Body, Controller, Get, HttpCode, Param, Post, Query, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { OriginalGame } from '@prisma/client';
import { OriginalsService } from './originals.service';
import { SeedPairService } from './seed-pair.service';
import {
  ClientSeedDto,
  DiceBetDto,
  KenoBetDto,
  LimboBetDto,
  MinesBetDto,
  PlinkoBetDto,
} from './dto/originals.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';

/** Bets are cheap to place, so the limit is generous but still bounded. */
const BET_THROTTLE = { default: { limit: 300, ttl: 60_000 } };

@Controller('games/originals')
@UseGuards(JwtAuthGuard)
export class OriginalsController {
  constructor(
    private readonly originals: OriginalsService,
    private readonly seeds: SeedPairService,
  ) {}

  @Public()
  @Get('rules')
  rules() {
    return this.originals.rules();
  }

  @Get('seeds')
  async activeSeeds(@CurrentUser() user: { id: string }) {
    return this.seeds.publicPair(await this.seeds.active(user.id));
  }

  @Post('seeds/rotate')
  @HttpCode(200)
  @Throttle({ default: { limit: 20, ttl: 3_600_000 } })
  rotate(@CurrentUser() user: { id: string }, @Body() dto: ClientSeedDto) {
    return this.seeds.rotate(user.id, dto.clientSeed);
  }

  @Get('seeds/revealed')
  revealed(@CurrentUser() user: { id: string }, @Query('take') take?: string) {
    return this.seeds.revealedHistory(user.id, take ? Number(take) : undefined);
  }

  @Post('dice')
  @HttpCode(200)
  @Throttle(BET_THROTTLE)
  dice(@CurrentUser() user: { id: string }, @Body() dto: DiceBetDto) {
    return this.originals.dice(user.id, BigInt(dto.amount), dto.target, dto.direction);
  }

  @Post('limbo')
  @HttpCode(200)
  @Throttle(BET_THROTTLE)
  limbo(@CurrentUser() user: { id: string }, @Body() dto: LimboBetDto) {
    return this.originals.limbo(user.id, BigInt(dto.amount), dto.target);
  }

  @Post('plinko')
  @HttpCode(200)
  @Throttle(BET_THROTTLE)
  plinko(@CurrentUser() user: { id: string }, @Body() dto: PlinkoBetDto) {
    return this.originals.plinko(user.id, BigInt(dto.amount), dto.rows, dto.risk);
  }

  @Post('keno')
  @HttpCode(200)
  @Throttle(BET_THROTTLE)
  keno(@CurrentUser() user: { id: string }, @Body() dto: KenoBetDto) {
    return this.originals.keno(user.id, BigInt(dto.amount), dto.picks, dto.risk);
  }

  @Post('mines')
  @HttpCode(200)
  @Throttle(BET_THROTTLE)
  mines(@CurrentUser() user: { id: string }, @Body() dto: MinesBetDto) {
    return this.originals.mines(user.id, BigInt(dto.amount), dto.mines, dto.tiles);
  }

  @Get('history')
  history(
    @CurrentUser() user: { id: string },
    @Query('game') game?: OriginalGame,
    @Query('take') take?: string,
  ) {
    return this.originals.history(user.id, { game, take: take ? Number(take) : undefined });
  }

  @Get('verify/:betId')
  verify(@CurrentUser() user: { id: string }, @Param('betId') betId: string) {
    return this.originals.verify(user.id, betId);
  }
}

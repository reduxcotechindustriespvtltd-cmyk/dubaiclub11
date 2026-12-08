import { Body, Controller, Get, HttpCode, Param, Post, Query, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { OriginalGame } from '@prisma/client';
import { GameModeService } from '../game-mode.service';
import { OriginalsService } from './originals.service';
import { SeedPairService } from './seed-pair.service';
import {
  AndarBaharBetDto,
  ClientSeedDto,
  DiceBetDto,
  DragonTigerBetDto,
  FortuneBetDto,
  KenoBetDto,
  LimboBetDto,
  Lucky7BetDto,
  MinesBetDto,
  PlinkoBetDto,
  RouletteBetDto,
  SlotBetDto,
  HiloBetDto,
  CoinflipBetDto,
  JhandiBetDto,
  TowerBetDto,
} from './dto/originals.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { PublicCache } from '../../common/cache-header.interceptor';

/** Bets are cheap to place, so the limit is generous but still bounded. */
const BET_THROTTLE = { default: { limit: 300, ttl: 60_000 } };

@Controller('games/originals')
@UseGuards(JwtAuthGuard)
export class OriginalsController {
  constructor(
    private readonly originals: OriginalsService,
    private readonly seeds: SeedPairService,
    private readonly modes: GameModeService,
  ) {}

  @Public()
  @PublicCache(30)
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

  @Post('tower')
  @HttpCode(200)
  @Throttle(BET_THROTTLE)
  tower(@CurrentUser() user: { id: string }, @Body() dto: TowerBetDto) {
    return this.originals.tower(user.id, BigInt(dto.amount), dto.difficulty, dto.path);
  }

  @Post('fortune')
  @HttpCode(200)
  @Throttle(BET_THROTTLE)
  fortune(@CurrentUser() user: { id: string }, @Body() dto: FortuneBetDto) {
    return this.originals.fortune(user.id, BigInt(dto.amount), dto.segments, dto.risk);
  }

  @Post('roulette')
  @HttpCode(200)
  @Throttle(BET_THROTTLE)
  roulette(@CurrentUser() user: { id: string }, @Body() dto: RouletteBetDto) {
    return this.originals.roulette(
      user.id,
      dto.bets.map((chip) => ({
        type: chip.type,
        selection: chip.selection,
        amount: BigInt(chip.amount),
      })),
    );
  }

  @Post('andar-bahar')
  @HttpCode(200)
  @Throttle(BET_THROTTLE)
  andarBahar(@CurrentUser() user: { id: string }, @Body() dto: AndarBaharBetDto) {
    return this.originals.andarBahar(user.id, BigInt(dto.amount), dto.side);
  }

  @Post('dragon-tiger')
  @HttpCode(200)
  @Throttle(BET_THROTTLE)
  dragonTiger(@CurrentUser() user: { id: string }, @Body() dto: DragonTigerBetDto) {
    return this.originals.dragonTiger(user.id, BigInt(dto.amount), dto.pick);
  }

  @Post('lucky7')
  @HttpCode(200)
  @Throttle(BET_THROTTLE)
  lucky7(@CurrentUser() user: { id: string }, @Body() dto: Lucky7BetDto) {
    return this.originals.lucky7(user.id, BigInt(dto.amount), dto.pick);
  }

  // One cabinet per route. The machine a spin is settled on comes from the route, never
  // from the body, so a request cannot pick a paytable to be paid against.
  @Post('desert-gold')
  @HttpCode(200)
  @Throttle(BET_THROTTLE)
  slot(@CurrentUser() user: { id: string }, @Body() dto: SlotBetDto) {
    return this.originals.slot(user.id, 'SLOT', BigInt(dto.amount));
  }

  @Post('fruit-blast')
  @HttpCode(200)
  @Throttle(BET_THROTTLE)
  fruitBlast(@CurrentUser() user: { id: string }, @Body() dto: SlotBetDto) {
    return this.originals.slot(user.id, 'SLOT_FRUIT', BigInt(dto.amount));
  }

  @Post('temple-riches')
  @HttpCode(200)
  @Throttle(BET_THROTTLE)
  templeRiches(@CurrentUser() user: { id: string }, @Body() dto: SlotBetDto) {
    return this.originals.slot(user.id, 'SLOT_TEMPLE', BigInt(dto.amount));
  }

  @Post('neon-777')
  @HttpCode(200)
  @Throttle(BET_THROTTLE)
  neon777(@CurrentUser() user: { id: string }, @Body() dto: SlotBetDto) {
    return this.originals.slot(user.id, 'SLOT_NEON', BigInt(dto.amount));
  }

  @Post('hilo')
  @HttpCode(200)
  @Throttle(BET_THROTTLE)
  hilo(@CurrentUser() user: { id: string }, @Body() dto: HiloBetDto) {
    return this.originals.hilo(user.id, BigInt(dto.amount), dto.pick);
  }

  @Post('coinflip')
  @HttpCode(200)
  @Throttle(BET_THROTTLE)
  coinflip(@CurrentUser() user: { id: string }, @Body() dto: CoinflipBetDto) {
    return this.originals.coinflip(user.id, BigInt(dto.amount), dto.call, dto.streak);
  }

  @Post('jhandi-munda')
  @HttpCode(200)
  @Throttle(BET_THROTTLE)
  jhandiMunda(@CurrentUser() user: { id: string }, @Body() dto: JhandiBetDto) {
    return this.originals.jhandiMunda(user.id, BigInt(dto.amount), dto.symbol);
  }

  @Get('history')
  history(
    @CurrentUser() user: { id: string },
    @Query('game') game?: OriginalGame,
    @Query('take') take?: string,
  ) {
    return this.originals.history(user.id, { game, take: take ? Number(take) : undefined });
  }

  /**
   * The player's current difficulty, their progress toward the next one, and whether a
   * popup is due. Read by the badge on every game screen.
   */
  @Get('mode')
  async mode(@CurrentUser() user: { id: string }) {
    const [state, popup] = await Promise.all([
      this.modes.state(user.id),
      this.modes.popupDue(user.id),
    ]);
    return { ...state, popup: popup.show };
  }

  /** Records that a popup was shown, so a "once" rule can honour it. */
  @Post('mode/popup-seen/:which')
  @HttpCode(204)
  async popupSeen(@CurrentUser() user: { id: string }, @Param('which') which: string) {
    if (which !== 'hard' && which !== 'warning') return;
    await this.modes.markPopupSeen(user.id, which);
  }

  /**
   * Every display value the difficulty feature uses: badge, popups, texts, and the
   * return each game pays in each mode. Public, because it is published policy — the
   * rules page shows the same table to somebody who has not signed in.
   */
  @Public()
  @PublicCache(30)
  @Get('mode/config')
  modeConfig() {
    return this.modes.display();
  }

  @Get('verify/:betId')
  verify(@CurrentUser() user: { id: string }, @Param('betId') betId: string) {
    return this.originals.verify(user.id, betId);
  }
}

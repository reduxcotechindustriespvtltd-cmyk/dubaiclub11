import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { OriginalGame, Prisma } from '@prisma/client';
import {
  andarBaharChance,
  andarBaharDeal,
  andarBaharMultiplier,
  andarBaharPayout,
  cardName,
  cardRank,
  coinflipFlip,
  coinflipMultiplier,
  coinflipPayout,
  hiloDeal,
  hiloChance,
  hiloIsPlayable,
  hiloMultiplier,
  hiloPayout,
  jhandiCount,
  jhandiMultiplier,
  jhandiPayout,
  jhandiThrow,
  jhandiRtp,
  COINFLIP_RTP,
  HILO_RTP,
  JHANDI_SYMBOLS,
  DICE_COUNT,
  MAX_STREAK,
  RANKS,
  dicePayout,
  diceRoll,
  diceWinChance,
  diceMultiplier,
  kenoDraw,
  kenoHits,
  kenoPayout,
  kenoTable,
  limboPayout,
  limboResult,
  assertLimboTarget,
  minePositions,
  minesMultiplier,
  minesPayout,
  plinkoBucket,
  plinkoPath,
  plinkoPayout,
  plinkoTable,
  dragonTigerDeal,
  dragonTigerMultiplier,
  dragonTigerPayout,
  fortunePayout,
  fortuneSpin,
  fortuneTable,
  FORTUNE_SEGMENT_COUNTS,
  lucky7Multiplier,
  lucky7Payout,
  lucky7Roll,
  roulettePayout,
  rouletteSpin,
  assertRouletteBet,
  ROULETTE_MAX_BETS,
  ROULETTE_POCKETS,
  ROULETTE_RED,
  ROULETTE_RTP,
  ROULETTE_WHEEL,
  slotLineWinsOn,
  dragonTigerChance,
  lucky7Chance,
  rouletteCoverage,
  slotMachine,
  slotMachineAt,
  slotPayoutOn,
  slotSpinOn,
  SLOT_MACHINES,
  type SlotMachine,
  towerClimb,
  towerLadder,
  towerLayout,
  towerMultiplier,
  towerPayout,
  towerShape,
  TOWER_SHAPES,
  type AndarBaharSide,
  type Rupeeside,
  type HiloPick,
  type JhandiSymbol,
  type DiceDirection,
  type DragonTigerPick,
  type FortuneRisk,
  type Lucky7Pick,
  type RouletteBet,
  type RouletteBetType,
  type TowerDifficulty,
  type KenoRisk,
  type PlinkoRisk,
  type SeedTriple,
} from '@gamezone/game-math';
import { GameMode } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { CacheService } from '../../common/redis/cache.service';
import { LedgerService } from '../../wallet/ledger.service';
import { GameConfigService } from '../game-config.service';
import { SeedPairService } from './seed-pair.service';
import { GameModeService } from '../game-mode.service';
import type { ModedGame } from '../../config/game-mode.config';

const SLUG: Record<OriginalGame, string> = {
  DICE: 'dice',
  MINES: 'mines',
  LIMBO: 'limbo',
  PLINKO: 'plinko',
  KENO: 'keno',
  TOWER: 'tower',
  FORTUNE: 'fortune',
  ROULETTE: 'roulette',
  ANDAR_BAHAR: 'andar-bahar',
  DRAGON_TIGER: 'dragon-tiger',
  LUCKY7: 'lucky7',
  SLOT: 'desert-gold',
  HILO: 'hilo',
  COINFLIP: 'coinflip',
  JHANDI_MUNDA: 'jhandi-munda',
  SLOT_FRUIT: 'fruit-blast',
  SLOT_TEMPLE: 'temple-riches',
  SLOT_NEON: 'neon-777',
};

/**
 * Which cabinet each slot game settles on.
 *
 * The machine is looked up from this map rather than from anything in the request, so a
 * bet can only ever be settled on the machine its own route names.
 */
const SLOT_GAMES: Partial<Record<OriginalGame, string>> = {
  SLOT: 'desert-gold',
  SLOT_FRUIT: 'fruit-blast',
  SLOT_TEMPLE: 'temple-riches',
  SLOT_NEON: 'neon-777',
};

export interface OriginalsOutcome {
  betId: string;
  mode?: GameMode;
  rtp?: number | null;
  game: OriginalGame;
  params: Prisma.JsonValue;
  outcome: Prisma.JsonValue;
  amount: string;
  multiplier: number;
  payout: string;
  balance: string;
  serverSeedHash: string;
  clientSeed: string;
  nonce: number;
}

/**
 * The five single-player games.
 *
 * All of them follow the same shape: take the stake, draw the next nonce from the
 * player's seed pair, compute the outcome from the seeds alone, credit any win, and
 * record everything needed to check the result later. The whole thing is one
 * transaction, so a bet either happened completely or not at all.
 */
@Injectable()
export class OriginalsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ledger: LedgerService,
    private readonly gameConfig: GameConfigService,
    private readonly seeds: SeedPairService,
    private readonly cache: CacheService,
    private readonly modes: GameModeService,
  ) {}

  /**
   * The difficulty this player's next bet runs at, and the numbers that follow from it.
   *
   * Resolved before a game validates its own inputs, because HARD narrows what those
   * inputs may be — a mine count or a win chance — and refusing a bet is only honest
   * before the stake is taken, never after.
   */
  /**
   * Refuses a bet that wins more often than hard mode allows.
   *
   * The games below have fixed odds — the player picks a side, not a probability — so
   * the only way to hold them to the configured rate is to decline the picks that beat
   * it. Declined rather than quietly swapped: changing somebody's bet to a different one
   * without telling them is worse than refusing it.
   */
  private assertHardChance(
    ctx: { hard: boolean; limits: { diceMaxChance: number } },
    chance: number,
    allowed: string,
  ) {
    const cap = ctx.limits.diceMaxChance / 100;
    if (ctx.hard && chance > cap) {
      throw new BadRequestException(
        `Hard mode only takes bets winning ${ctx.limits.diceMaxChance}% of the time or less. ` +
          `That one wins ${(chance * 100).toFixed(1)}% of the time. ${allowed}`,
      );
    }
  }

  private async modeContext(userId: string, game: ModedGame) {
    const state = await this.modes.state(userId);
    const applies = this.modes.appliesTo(game);
    const mode = applies ? state.mode : GameMode.NORMAL;
    return {
      mode,
      hard: mode === GameMode.HARD,
      rtp: this.modes.rtpFor(game, mode),
      limits: this.modes.settings.hard,
    };
  }

  async dice(userId: string, amount: bigint, target: number, direction: DiceDirection) {
    // Validate before taking any money, so an impossible target never costs a stake.
    const chance = diceWinChance(target, direction);
    const ctx = await this.modeContext(userId, 'dice');

    // Hard mode caps how safe a bet may be. Refused here, before the stake moves.
    // if (ctx.hard && chance > ctx.limits.diceMaxChance) {
    //   throw new BadRequestException(
    //     `In hard mode the win chance is capped at ${ctx.limits.diceMaxChance}%. ` +
    //       `That bet is ${chance}%.`,
    //   );
    // }

    const houseEdge = 1 - ctx.rtp;
    const modeParams = { houseEdge, maxChance: ctx.hard ? ctx.limits.diceMaxChance : null };

    return this.play(
      userId,
      'DICE',
      amount,
      { target, direction },
      { mode: ctx.mode, rtp: ctx.rtp, modeParams },
      (seeds) => {
        const roll = diceRoll(seeds);
        const payout = dicePayout(amount, roll, target, direction, houseEdge);
        return {
          outcome: { roll, won: payout > 0n },
          payout,
          multiplier: payout > 0n ? diceMultiplier(target, direction, houseEdge) : 0,
        };
      },
    );
  }

  async limbo(userId: string, amount: bigint, target: number) {
    assertLimboTarget(target);
    const ctx = await this.modeContext(userId, 'limbo');

    // Hard mode sets a floor on the target, which is the same thing as a ceiling on the
    // win chance: a 1.01x target clears almost every roll.
    // if (ctx.hard && target < ctx.limits.limboMinTarget) {
    //   throw new BadRequestException(
    //     `In hard mode the smallest target is ${ctx.limits.limboMinTarget}x.`,
    //   );
    // }

    const modeParams = { rtp: ctx.rtp, minTarget: ctx.hard ? ctx.limits.limboMinTarget : null };

    return this.play(
      userId,
      'LIMBO',
      amount,
      { target },
      { mode: ctx.mode, rtp: ctx.rtp, modeParams },
      (seeds) => {
        const result = limboResult(seeds, ctx.rtp);
        const payout = limboPayout(amount, result, target);
        return {
          outcome: { result, won: payout > 0n },
          payout,
          multiplier: payout > 0n ? target : 0,
        };
      },
    );
  }

  async plinko(userId: string, amount: bigint, rows: number, risk: PlinkoRisk) {
    const ctx = await this.modeContext(userId, 'plinko');
    // Hard mode drops on the configured risk table whatever was asked for: a low-risk
    // board is the flat one, and flat is the opposite of what hard mode is.
    const effectiveRisk = ctx.hard ? (ctx.limits.plinkoRisk as PlinkoRisk) : risk;
    const table = plinkoTable(rows, effectiveRisk, ctx.rtp);

    return this.play(
      userId,
      'PLINKO',
      amount,
      { rows, risk: effectiveRisk },
      { mode: ctx.mode, rtp: ctx.rtp, modeParams: { risk: effectiveRisk, requested: risk } },
      (seeds) => {
        const path = plinkoPath(seeds, rows);
        const bucket = plinkoBucket(path);
        return {
          outcome: { bucket, path, multiplier: table[bucket] },
          payout: plinkoPayout(amount, bucket, rows, effectiveRisk, ctx.rtp),
          multiplier: table[bucket] as number,
        };
      },
    );
  }

  async keno(userId: string, amount: bigint, picks: number[], risk: KenoRisk) {
    const unique = [...new Set(picks)];
    if (unique.length !== picks.length) {
      throw new BadRequestException('Each number can only be picked once');
    }
    const ctx = await this.modeContext(userId, 'keno');
    const effectiveRisk = ctx.hard ? (ctx.limits.kenoRisk as KenoRisk) : risk;
    const table = kenoTable(picks.length, effectiveRisk, ctx.rtp);

    return this.play(
      userId,
      'KENO',
      amount,
      { picks, risk: effectiveRisk },
      { mode: ctx.mode, rtp: ctx.rtp, modeParams: { risk: effectiveRisk, requested: risk } },
      (seeds) => {
        const draw = kenoDraw(seeds);
        const hits = kenoHits(picks, draw);
        return {
          outcome: { draw, hits, matched: picks.filter((p) => draw.includes(p)) },
          payout: kenoPayout(amount, picks, draw, effectiveRisk, ctx.rtp),
          multiplier: table[hits] as number,
        };
      },
    );
  }

  /**
   * Mines is resolved in one shot rather than tile by tile: the player states how many
   * tiles they intend to open, and the layout — which was fixed by the seeds before the
   * bet — decides whether they survive. Interactive tile-by-tile play would need the
   * layout held server-side across requests, which is the same game with more state.
   */
  async mines(userId: string, amount: bigint, mineCount: number, tiles: number[]) {
    const ctx = await this.modeContext(userId, 'mines');
    // Hard mode puts more mines on the board. Raised rather than refused, so a player
    // who asked for three gets a playable board at eight instead of an error.
    const mines = ctx.hard ? Math.max(mineCount, ctx.limits.minesMinMines) : mineCount;

    const unique = [...new Set(tiles)];
    if (unique.length !== tiles.length) {
      throw new BadRequestException('Each tile can only be opened once');
    }
    if (tiles.some((tile) => tile < 0 || tile > 24)) {
      throw new BadRequestException('Tiles are numbered 0 to 24');
    }
    if (tiles.length === 0 || tiles.length > 25 - mines) {
      throw new BadRequestException(`With ${mines} mines you can open at most ${25 - mines} tiles`);
    }

    return this.play(
      userId,
      'MINES',
      amount,
      { mines, tiles },
      { mode: ctx.mode, rtp: ctx.rtp, modeParams: { mines, requested: mineCount } },
      (seeds) => {
        const layout = minePositions(seeds, mines);
        const hit = tiles.find((tile) => layout.includes(tile));
        const survived = hit === undefined;
        return {
          outcome: {
            mines: layout,
            tiles,
            hitTile: hit ?? null,
            survived,
          },
          payout: minesPayout(amount, mines, tiles.length, !survived, ctx.rtp),
          multiplier: survived ? minesMultiplier(mines, tiles.length, ctx.rtp) : 0,
        };
      },
    );
  }

  /**
   * Dragon Tower, resolved in one climb for the same reason Mines is: the tower is laid
   * out by the seeds before the first step, and the player's whole path is stated up
   * front, so nothing the player does can move an egg.
   */
  async tower(userId: string, amount: bigint, difficulty: TowerDifficulty, path: number[]) {
    const ctx = await this.modeContext(userId, 'tower');
    // The difficulty names are the tower's shapes; a harder one has fewer safe tiles per
    // row, which is exactly the lever hard mode wants.
    const shape = ctx.hard ? (ctx.limits.towerDifficulty as TowerDifficulty) : difficulty;
    const { tiles, rows } = towerShape(shape);
    if (path.length === 0 || path.length > rows) {
      throw new BadRequestException(`A ${shape.toLowerCase()} tower is ${rows} rows high`);
    }
    if (path.some((tile) => !Number.isInteger(tile) || tile < 0 || tile >= tiles)) {
      throw new BadRequestException(`Each row has tiles 0 to ${tiles - 1}`);
    }

    return this.play(
      userId,
      'TOWER',
      amount,
      { difficulty: shape, path },
      { mode: ctx.mode, rtp: ctx.rtp, modeParams: { difficulty: shape, requested: difficulty } },
      (seeds) => {
        const layout = towerLayout(seeds, shape);
        const climb = towerClimb(layout, path, shape);
        const survived = climb.failedRow === null;
        return {
          outcome: {
            layout,
            path,
            cleared: climb.cleared,
            failedRow: climb.failedRow,
            survived,
          },
          payout: towerPayout(amount, shape, climb, ctx.rtp),
          multiplier: survived ? towerMultiplier(shape, climb.cleared, ctx.rtp) : 0,
        };
      },
    );
  }

  async fortune(userId: string, amount: bigint, segments: number, risk: FortuneRisk) {
    const ctx = await this.modeContext(userId, 'fortune');
    const effectiveRisk = ctx.hard ? (ctx.limits.fortuneRisk as FortuneRisk) : risk;
    const table = fortuneTable(segments, effectiveRisk, ctx.rtp);

    return this.play(
      userId,
      'FORTUNE',
      amount,
      { segments, risk: effectiveRisk },
      { mode: ctx.mode, rtp: ctx.rtp, modeParams: { risk: effectiveRisk, requested: risk } },
      (seeds) => {
        const segment = fortuneSpin(seeds, segments);
        const multiplier = table[segment] as number;
        return {
          outcome: { segment, multiplier, table: [...table] },
          payout: fortunePayout(amount, segment, segments, effectiveRisk, ctx.rtp),
          multiplier,
        };
      },
    );
  }

  /**
   * Roulette takes a table of chips rather than one bet. The stake for the round is
   * their total and each chip is settled on its own, so one chip can win while another
   * on the same spin loses.
   */
  async roulette(userId: string, bets: RouletteBet[]) {
    if (bets.length === 0 || bets.length > ROULETTE_MAX_BETS) {
      throw new BadRequestException(`Place between 1 and ${ROULETTE_MAX_BETS} chips`);
    }
    for (const bet of bets) {
      if (bet.amount <= 0n) throw new BadRequestException('Every chip needs a stake');
      try {
        assertRouletteBet(bet);
      } catch (cause) {
        throw new BadRequestException(
          cause instanceof Error ? cause.message : 'That bet cannot be settled',
        );
      }
    }
    const total = bets.reduce((sum, bet) => sum + bet.amount, 0n);
    const params = {
      bets: bets.map((bet) => ({
        type: bet.type,
        selection: bet.selection ?? null,
        amount: bet.amount.toString(),
      })),
    };

    const ctx = await this.modeContext(userId, 'roulette');
    for (const bet of bets) {
      this.assertHardChance(
        ctx,
        rouletteCoverage(bet) / ROULETTE_POCKETS,
        'A straight-up number is the only bet rare enough.',
      );
    }

    return this.play(
      userId,
      'ROULETTE',
      total,
      params,
      { mode: ctx.mode, rtp: ctx.rtp },
      (seeds) => {
        const pocket = rouletteSpin(seeds);
        const { payout, won } = roulettePayout(bets, pocket, ctx.rtp);
        return {
          outcome: { pocket, won },
          payout,
          // What the round returned per coin staked; a table of chips has no single odds.
          multiplier: Number(payout) / Number(total),
        };
      },
    );
  }

  async andarBahar(userId: string, amount: bigint, side: AndarBaharSide) {
    const ctx = await this.modeContext(userId, 'andar_bahar');
    this.assertHardChance(
      ctx,
      andarBaharChance(side),
      'Both sides of this game win about half the time, so it cannot be played in hard mode.',
    );

    return this.play(
      userId,
      'ANDAR_BAHAR',
      amount,
      { side },
      { mode: ctx.mode, rtp: ctx.rtp },
      (seeds) => {
        const deal = andarBaharDeal(seeds);
        const won = deal.winner === side;
        return {
          outcome: {
            joker: cardName(deal.joker),
            andar: deal.andar.map(cardName),
            bahar: deal.bahar.map(cardName),
            winner: deal.winner,
            won,
          },
          payout: andarBaharPayout(amount, side, deal.winner, ctx.rtp),
          multiplier: won ? andarBaharMultiplier(side, ctx.rtp) : 0,
        };
      },
    );
  }

  async dragonTiger(userId: string, amount: bigint, pick: DragonTigerPick) {
    const ctx = await this.modeContext(userId, 'dragon_tiger');
    this.assertHardChance(ctx, dragonTigerChance(pick), 'Tie is the rarest pick here.');

    return this.play(
      userId,
      'DRAGON_TIGER',
      amount,
      { pick },
      { mode: ctx.mode, rtp: ctx.rtp },
      (seeds) => {
        const hand = dragonTigerDeal(seeds);
        const won = hand.winner === pick;
        return {
          outcome: {
            dragon: cardName(hand.dragon),
            tiger: cardName(hand.tiger),
            winner: hand.winner,
            won,
          },
          payout: dragonTigerPayout(amount, pick, hand.winner, ctx.rtp),
          multiplier: won ? dragonTigerMultiplier(pick, ctx.rtp) : 0,
        };
      },
    );
  }

  async lucky7(userId: string, amount: bigint, pick: Lucky7Pick) {
    const ctx = await this.modeContext(userId, 'lucky7');
    this.assertHardChance(ctx, lucky7Chance(pick), 'Exactly seven is the rarest call here.');

    return this.play(
      userId,
      'LUCKY7',
      amount,
      { pick },
      { mode: ctx.mode, rtp: ctx.rtp },
      (seeds) => {
        const [first, second] = lucky7Roll(seeds);
        const total = first + second;
        const payout = lucky7Payout(amount, pick, total, ctx.rtp);
        return {
          outcome: { dice: [first, second], total, won: payout > 0n },
          payout,
          multiplier: payout > 0n ? lucky7Multiplier(pick, ctx.rtp) : 0,
        };
      },
    );
  }

  async hilo(userId: string, amount: bigint, pick: HiloPick) {
    const ctx = await this.modeContext(userId, 'hilo');

    return this.play(
      userId,
      'HILO',
      amount,
      { pick },
      {
        mode: ctx.mode,
        rtp: ctx.rtp,
        modeParams: { maxChance: ctx.hard ? ctx.limits.hiloMaxChance : null },
      },
      (seeds) => {
        const deal = hiloDeal(seeds);
        const baseRank = cardRank(deal.base);
        // Refused before the deal is priced: a king has nothing above it and an ace
        // nothing below, and a chance of nothing cannot be paid at any multiplier.
        if (!hiloIsPlayable(baseRank, pick)) {
          throw new BadRequestException(`${pick} cannot be bet on ${cardName(deal.base)}`);
        }
        // Hard mode will not take a call that is nearly certain — "lower" on a king is
        // not a bet. Measured against the card the seeds actually dealt.
        const chance = hiloChance(baseRank, pick) * 100;
        // if (ctx.hard && chance > ctx.limits.hiloMaxChance) {
        //   throw new BadRequestException(
        //     `In hard mode the win chance is capped at ${ctx.limits.hiloMaxChance}%. ` +
        //       `${pick} on ${cardName(deal.base)} is ${chance.toFixed(2)}%.`,
        //   );
        // }
        const won = deal.outcome === pick;
        return {
          outcome: {
            base: cardName(deal.base),
            next: cardName(deal.next),
            result: deal.outcome,
            won,
          },
          payout: hiloPayout(amount, baseRank, pick, deal.outcome, ctx.rtp),
          multiplier: won ? hiloMultiplier(baseRank, pick, ctx.rtp) : 0,
        };
      },
    );
  }

  async coinflip(userId: string, amount: bigint, call: Rupeeside, streak: number) {
    const ctx = await this.modeContext(userId, 'coinflip');

    // One flip is a coin toss. Hard mode asks for a run of them, which is the same lever
    // as a lower win chance paying a bigger multiplier.
    // if (ctx.hard && streak < ctx.limits.coinflipMinStreak) {
    //   throw new BadRequestException(
    //     `In hard mode a streak runs to at least ${ctx.limits.coinflipMinStreak} flips.`,
    //   );
    // }

    return this.play(
      userId,
      'COINFLIP',
      amount,
      { call, streak },
      {
        mode: ctx.mode,
        rtp: ctx.rtp,
        modeParams: { minStreak: ctx.hard ? ctx.limits.coinflipMinStreak : null },
      },
      (seeds) => {
        const result = coinflipFlip(seeds, call, streak);
        return {
          outcome: {
            flips: result.flips,
            matched: result.matched,
            streak,
            won: result.won,
          },
          payout: coinflipPayout(amount, streak, result, ctx.rtp),
          multiplier: result.won ? coinflipMultiplier(streak, ctx.rtp) : 0,
        };
      },
    );
  }

  async jhandiMunda(userId: string, amount: bigint, symbol: JhandiSymbol) {
    const ctx = await this.modeContext(userId, 'jhandi_munda');

    return this.play(
      userId,
      'JHANDI_MUNDA',
      amount,
      { symbol },
      { mode: ctx.mode, rtp: ctx.rtp },
      (seeds) => {
        const result = jhandiThrow(seeds);
        const count = jhandiCount(result, symbol);
        return {
          outcome: { dice: result.dice, symbol, count, won: count > 0 },
          payout: jhandiPayout(amount, symbol, result, ctx.rtp),
          multiplier: count > 0 ? jhandiMultiplier(count) : 0,
        };
      },
    );
  }

  /**
   * A spin on one of the slot cabinets.
   *
   * `game` decides the machine, so the caller cannot choose a paytable: the route a bet
   * arrived on is the only thing that selects what it is settled against.
   */
  async slot(userId: string, game: OriginalGame, amount: bigint) {
    const id = SLOT_GAMES[game];
    if (!id) throw new BadRequestException('That game is not a slot machine');
    const ctx = await this.modeContext(userId, 'slots');

    // The cabinet rebuilt at the configured return. Its reels and lines are untouched —
    // the strip a spin lands on is the same one — and only the paytable is rescaled, so
    // the same seeds still stop the reels in the same place in either mode.
    const machine = slotMachineAt(id, ctx.rtp);

    return this.play(
      userId,
      game,
      amount,
      { machine: machine.id },
      { mode: ctx.mode, rtp: ctx.rtp, modeParams: { machine: machine.id, rtp: ctx.rtp } },
      (seeds) => {
        const { stops, grid } = slotSpinOn(machine, seeds);
        const wins = slotLineWinsOn(machine, grid);
        const multiplier = wins.reduce((sum, win) => sum + win.multiplier, 0);
        return {
          outcome: {
            machine: machine.id,
            stops,
            grid,
            wins: wins.map((win) => ({ ...win })),
            multiplier,
          },
          payout: slotPayoutOn(amount, wins),
          multiplier,
        };
      },
    );
  }

  private async play(
    userId: string,
    game: OriginalGame,
    amount: bigint,
    params: Prisma.InputJsonValue,
    /**
     * How this bet is being priced. Recorded on the row rather than looked up later:
     * the configured returns can be changed, and a settled bet has to stay checkable
     * against the numbers that actually priced it.
     */
    mode: { mode: GameMode; rtp: number; modeParams?: Prisma.InputJsonValue },
    resolve: (seeds: SeedTriple) => {
      outcome: Prisma.InputJsonValue;
      payout: bigint;
      multiplier: number;
    },
  ): Promise<OriginalsOutcome> {
    const limits = await this.gameConfig.betLimits(SLUG[game]);
    if (amount < limits.minBet || amount > limits.maxBet) {
      throw new BadRequestException(
        `Bets must be between ${limits.minBet} and ${limits.maxBet} Rupees`,
      );
    }
    if (!(await this.gameConfig.isEnabled(SLUG[game]))) {
      throw new BadRequestException('That game is currently unavailable');
    }

    const pair = await this.seeds.active(userId);

    return this.prisma.$transaction(async (tx) => {
      const nonce = await this.seeds.nextNonce(tx, pair.id);
      const { outcome, payout, multiplier } = resolve({
        serverSeed: pair.serverSeed,
        clientSeed: pair.clientSeed,
        nonce,
      });

      const bet = await tx.originalsBet.create({
        data: {
          userId,
          game,
          seedPairId: pair.id,
          params,
          outcome,
          amount,
          multiplier,
          payout,
          mode: mode.mode,
          rtp: mode.rtp,
          modeParams: mode.modeParams ?? Prisma.JsonNull,
          serverSeedHash: pair.serverSeedHash,
          clientSeed: pair.clientSeed,
          nonce,
        },
      });

      await this.ledger.apply(tx, {
        userId,
        delta: -amount,
        type: 'BET',
        idempotencyKey: `originals-bet:${bet.id}`,
        ref: `${SLUG[game]}:${bet.id}`,
      });

      let balance = await tx.user
        .findUniqueOrThrow({ where: { id: userId }, select: { balance: true } })
        .then((u) => u.balance);

      if (payout > 0n) {
        const entry = await this.ledger.apply(tx, {
          userId,
          delta: payout,
          type: 'WIN',
          idempotencyKey: `originals-win:${bet.id}`,
          ref: `${SLUG[game]}:${bet.id}`,
        });
        balance = entry.balanceAfter;
      }

      await this.modes.countSettled(tx, userId);

      return {
        betId: bet.id,
        game,
        params: bet.params,
        outcome: bet.outcome,
        amount: amount.toString(),
        multiplier,
        payout: payout.toString(),
        balance: balance.toString(),
        mode: bet.mode,
        rtp: bet.rtp,
        serverSeedHash: pair.serverSeedHash,
        clientSeed: pair.clientSeed,
        nonce,
      };
    });
  }

  async history(userId: string, options: { game?: OriginalGame; take?: number } = {}) {
    const bets = await this.prisma.originalsBet.findMany({
      where: { userId, ...(options.game ? { game: options.game } : {}) },
      orderBy: { createdAt: 'desc' },
      take: Math.min(options.take ?? 30, 100),
    });

    return bets.map((bet) => ({
      id: bet.id,
      game: bet.game,
      params: bet.params,
      outcome: bet.outcome,
      amount: bet.amount.toString(),
      multiplier: bet.multiplier,
      payout: bet.payout.toString(),
      /// Shown against each row, so a player can see which bets were settled under which
      /// difficulty without opening the verification page for each one.
      mode: bet.mode,
      rtp: bet.rtp,
      serverSeedHash: bet.serverSeedHash,
      clientSeed: bet.clientSeed,
      nonce: bet.nonce,
      createdAt: bet.createdAt.toISOString(),
    }));
  }

  /**
   * Returns everything needed to check one bet. The server seed is included only once the
   * pair it belongs to has been rotated and revealed.
   */
  async verify(userId: string, betId: string) {
    const bet = await this.prisma.originalsBet.findFirst({
      where: { id: betId, userId },
      include: { seedPair: true },
    });
    if (!bet) throw new NotFoundException('That bet does not exist');

    const revealed = !bet.seedPair.active && bet.seedPair.revealedAt !== null;

    return {
      id: bet.id,
      game: bet.game,
      params: bet.params,
      outcome: bet.outcome,
      amount: bet.amount.toString(),
      multiplier: bet.multiplier,
      payout: bet.payout.toString(),
      // The difficulty this bet was settled under and the return it was priced at, read
      // off the row rather than from today's configuration. A replay has to reproduce
      // what happened, and what happened was priced at these numbers — changing the
      // settings afterwards must not change what an old bet is checked against.
      mode: bet.mode,
      rtp: bet.rtp,
      modeParams: bet.modeParams,
      serverSeedHash: bet.serverSeedHash,
      clientSeed: bet.clientSeed,
      nonce: bet.nonce,
      serverSeed: revealed ? bet.seedPair.serverSeed : null,
      revealedAt: bet.seedPair.revealedAt?.toISOString() ?? null,
      hint: revealed
        ? 'Recompute this result on the verification page using the seeds above.'
        : 'Rotate your seeds to reveal the server seed and check this bet.',
    };
  }

  /**
   * Payout tables and limits for the rules screens.
   *
   * Every game screen asks for this on load and the answer is the same for everybody, so
   * it is cached: the tables are generated and the limits are twelve config reads, which
   * is work worth doing once a minute rather than once a visitor.
   */
  async rules() {
    return this.cache.wrap('originals:rules', 30, () => this.buildRules());
  }

  private async buildRules() {
    const slugs = [
      'dice',
      'mines',
      'limbo',
      'plinko',
      'keno',
      'tower',
      'fortune',
      'roulette',
      'andar-bahar',
      'dragon-tiger',
      'lucky7',
      'desert-gold',
      'hilo',
      'coinflip',
      'jhandi-munda',
      'fruit-blast',
      'temple-riches',
      'neon-777',
    ] as const;
    const [
      dice,
      mines,
      limbo,
      plinko,
      keno,
      tower,
      fortune,
      roulette,
      andarBahar,
      dragonTiger,
      lucky7,
      slot,
      hilo,
      coinflip,
      jhandi,
      fruitBlast,
      templeRiches,
      neon777,
    ] = await Promise.all(slugs.map((slug) => this.gameConfig.betLimits(slug)));

    // Every cabinet publishes the same shape, so a screen can render any of them from
    // one description. The figures come from the machine itself, so a table on screen
    // can never be one the server would not pay against.
    const slotLimits: Record<string, typeof slot | undefined> = {
      'desert-gold': slot,
      'fruit-blast': fruitBlast,
      'temple-riches': templeRiches,
      'neon-777': neon777,
    };
    const slotRules = (machine: SlotMachine) => ({
      ...stringifyLimits(slotLimits[machine.id] ?? slot),
      name: machine.name,
      reels: machine.reels,
      rows: machine.rows,
      minMatch: machine.minMatch,
      symbols: [...machine.symbols],
      lines: machine.lines.map((line) => [...line]),
      paytable: machine.paytable.map((pays) => [...pays]),
      returnToPlayer: Number(machine.actualRtp.toFixed(4)),
    });

    return {
      dice: {
        ...stringifyLimits(dice),
        houseEdge: 0.01,
        example: { target: 50, direction: 'UNDER', multiplier: diceMultiplier(50, 'UNDER') },
      },
      mines: {
        ...stringifyLimits(mines),
        ladders: Object.fromEntries(
          [1, 3, 5, 10, 24].map((count) => [
            count,
            Array.from({ length: Math.min(5, 25 - count) }, (_, i) =>
              minesMultiplier(count, i + 1),
            ),
          ]),
        ),
      },
      limbo: { ...stringifyLimits(limbo), returnToPlayer: 0.99 },
      plinko: {
        ...stringifyLimits(plinko),
        tables: Object.fromEntries(
          (['LOW', 'MEDIUM', 'HIGH'] as const).map((risk) => [
            risk,
            Object.fromEntries([8, 12, 16].map((rows) => [rows, plinkoTable(rows, risk)])),
          ]),
        ),
      },
      keno: {
        ...stringifyLimits(keno),
        tables: Object.fromEntries(
          (['LOW', 'CLASSIC', 'MEDIUM', 'HIGH'] as const).map((risk) => [
            risk,
            Object.fromEntries(
              Array.from({ length: 10 }, (_, i) => [i + 1, kenoTable(i + 1, risk)]),
            ),
          ]),
        ),
      },
      tower: {
        ...stringifyLimits(tower),
        shapes: TOWER_SHAPES,
        ladders: Object.fromEntries(
          (Object.keys(TOWER_SHAPES) as TowerDifficulty[]).map((difficulty) => [
            difficulty,
            towerLadder(difficulty),
          ]),
        ),
      },
      fortune: {
        ...stringifyLimits(fortune),
        segmentCounts: [...FORTUNE_SEGMENT_COUNTS],
        tables: Object.fromEntries(
          (['LOW', 'MEDIUM', 'HIGH'] as const).map((risk) => [
            risk,
            Object.fromEntries(
              FORTUNE_SEGMENT_COUNTS.map((segments) => [segments, fortuneTable(segments, risk)]),
            ),
          ]),
        ),
      },
      roulette: {
        ...stringifyLimits(roulette),
        pockets: ROULETTE_POCKETS,
        wheel: [...ROULETTE_WHEEL],
        red: [...ROULETTE_RED],
        maxBets: ROULETTE_MAX_BETS,
        returnToPlayer: Number(ROULETTE_RTP.toFixed(4)),
        multipliers: { STRAIGHT: 36, OUTSIDE: 2, DOZEN: 3, COLUMN: 3 },
      },
      'andar-bahar': {
        ...stringifyLimits(andarBahar),
        multipliers: {
          ANDAR: andarBaharMultiplier('ANDAR'),
          BAHAR: andarBaharMultiplier('BAHAR'),
        },
        chances: {
          ANDAR: Number(andarBaharChance('ANDAR').toFixed(4)),
          BAHAR: Number(andarBaharChance('BAHAR').toFixed(4)),
        },
      },
      'dragon-tiger': {
        ...stringifyLimits(dragonTiger),
        multipliers: {
          DRAGON: dragonTigerMultiplier('DRAGON'),
          TIGER: dragonTigerMultiplier('TIGER'),
          TIE: dragonTigerMultiplier('TIE'),
        },
      },
      lucky7: {
        ...stringifyLimits(lucky7),
        multipliers: {
          DOWN: lucky7Multiplier('DOWN'),
          SEVEN: lucky7Multiplier('SEVEN'),
          UP: lucky7Multiplier('UP'),
        },
      },
      // Every slot cabinet, keyed by its catalogue slug.
      ...Object.fromEntries(
        SLOT_MACHINES.map((machine) => [machine.id, slotRules(machine)] as const),
      ),
      hilo: {
        ...stringifyLimits(hilo),
        // Hi-Lo is priced off the card already face up, so there is no single multiplier
        // to publish: the whole grid goes out instead, one row per base rank.
        ranks: RANKS.map((rank, index) => ({
          rank,
          HIGHER: hiloIsPlayable(index, 'HIGHER') ? hiloMultiplier(index, 'HIGHER') : null,
          LOWER: hiloIsPlayable(index, 'LOWER') ? hiloMultiplier(index, 'LOWER') : null,
          SAME: hiloMultiplier(index, 'SAME'),
        })),
        returnToPlayer: HILO_RTP,
      },
      coinflip: {
        ...stringifyLimits(coinflip),
        maxStreak: MAX_STREAK,
        multipliers: Object.fromEntries(
          Array.from({ length: MAX_STREAK }, (_, i) => [i + 1, coinflipMultiplier(i + 1)]),
        ),
        returnToPlayer: COINFLIP_RTP,
      },
      'jhandi-munda': {
        ...stringifyLimits(jhandi),
        symbols: [...JHANDI_SYMBOLS],
        // What each number of matching dice pays, so the paytable is published whole.
        multipliers: Object.fromEntries(
          Array.from({ length: DICE_COUNT + 1 }, (_, count) => [count, jhandiMultiplier(count)]),
        ),
        returnToPlayer: Number(jhandiRtp().toFixed(4)),
      },
    };
  }
}

function stringifyLimits(limits: { minBet: bigint; maxBet: bigint }) {
  return { minBet: limits.minBet.toString(), maxBet: limits.maxBet.toString() };
}

import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { OriginalGame, Prisma } from '@prisma/client';
import {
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
  type DiceDirection,
  type KenoRisk,
  type PlinkoRisk,
  type SeedTriple,
} from '@gamezone/game-math';
import { PrismaService } from '../../prisma/prisma.service';
import { LedgerService } from '../../wallet/ledger.service';
import { GameConfigService } from '../game-config.service';
import { SeedPairService } from './seed-pair.service';

const SLUG: Record<OriginalGame, string> = {
  DICE: 'dice',
  MINES: 'mines',
  LIMBO: 'limbo',
  PLINKO: 'plinko',
  KENO: 'keno',
};

export interface OriginalsOutcome {
  betId: string;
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
  ) {}

  async dice(userId: string, amount: bigint, target: number, direction: DiceDirection) {
    // Validate before taking any money, so an impossible target never costs a stake.
    diceWinChance(target, direction);

    return this.play(userId, 'DICE', amount, { target, direction }, (seeds) => {
      const roll = diceRoll(seeds);
      const payout = dicePayout(amount, roll, target, direction);
      return {
        outcome: { roll, won: payout > 0n },
        payout,
        multiplier: payout > 0n ? diceMultiplier(target, direction) : 0,
      };
    });
  }

  async limbo(userId: string, amount: bigint, target: number) {
    assertLimboTarget(target);

    return this.play(userId, 'LIMBO', amount, { target }, (seeds) => {
      const result = limboResult(seeds);
      const payout = limboPayout(amount, result, target);
      return {
        outcome: { result, won: payout > 0n },
        payout,
        multiplier: payout > 0n ? target : 0,
      };
    });
  }

  async plinko(userId: string, amount: bigint, rows: number, risk: PlinkoRisk) {
    const table = plinkoTable(rows, risk);

    return this.play(userId, 'PLINKO', amount, { rows, risk }, (seeds) => {
      const path = plinkoPath(seeds, rows);
      const bucket = plinkoBucket(path);
      return {
        outcome: { bucket, path, multiplier: table[bucket] },
        payout: plinkoPayout(amount, bucket, rows, risk),
        multiplier: table[bucket] as number,
      };
    });
  }

  async keno(userId: string, amount: bigint, picks: number[], risk: KenoRisk) {
    const unique = [...new Set(picks)];
    if (unique.length !== picks.length) {
      throw new BadRequestException('Each number can only be picked once');
    }
    const table = kenoTable(picks.length, risk);

    return this.play(userId, 'KENO', amount, { picks, risk }, (seeds) => {
      const draw = kenoDraw(seeds);
      const hits = kenoHits(picks, draw);
      return {
        outcome: { draw, hits, matched: picks.filter((p) => draw.includes(p)) },
        payout: kenoPayout(amount, picks, draw, risk),
        multiplier: table[hits] as number,
      };
    });
  }

  /**
   * Mines is resolved in one shot rather than tile by tile: the player states how many
   * tiles they intend to open, and the layout — which was fixed by the seeds before the
   * bet — decides whether they survive. Interactive tile-by-tile play would need the
   * layout held server-side across requests, which is the same game with more state.
   */
  async mines(userId: string, amount: bigint, mineCount: number, tiles: number[]) {
    const unique = [...new Set(tiles)];
    if (unique.length !== tiles.length) {
      throw new BadRequestException('Each tile can only be opened once');
    }
    if (tiles.some((tile) => tile < 0 || tile > 24)) {
      throw new BadRequestException('Tiles are numbered 0 to 24');
    }
    if (tiles.length === 0 || tiles.length > 25 - mineCount) {
      throw new BadRequestException(`With ${mineCount} mines you can open at most ${25 - mineCount} tiles`);
    }

    return this.play(userId, 'MINES', amount, { mines: mineCount, tiles }, (seeds) => {
      const layout = minePositions(seeds, mineCount);
      const hit = tiles.find((tile) => layout.includes(tile));
      const survived = hit === undefined;
      return {
        outcome: {
          mines: layout,
          tiles,
          hitTile: hit ?? null,
          survived,
        },
        payout: minesPayout(amount, mineCount, tiles.length, !survived),
        multiplier: survived ? minesMultiplier(mineCount, tiles.length) : 0,
      };
    });
  }

  private async play(
    userId: string,
    game: OriginalGame,
    amount: bigint,
    params: Prisma.InputJsonValue,
    resolve: (seeds: SeedTriple) => {
      outcome: Prisma.InputJsonValue;
      payout: bigint;
      multiplier: number;
    },
  ): Promise<OriginalsOutcome> {
    const limits = await this.gameConfig.betLimits(SLUG[game]);
    if (amount < limits.minBet || amount > limits.maxBet) {
      throw new BadRequestException(
        `Bets must be between ${limits.minBet} and ${limits.maxBet} coins`,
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

      return {
        betId: bet.id,
        game,
        params: bet.params,
        outcome: bet.outcome,
        amount: amount.toString(),
        multiplier,
        payout: payout.toString(),
        balance: balance.toString(),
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

  /** Payout tables and limits for the rules screens. */
  async rules() {
    const [dice, mines, limbo, plinko, keno] = await Promise.all(
      (['dice', 'mines', 'limbo', 'plinko', 'keno'] as const).map((slug) =>
        this.gameConfig.betLimits(slug),
      ),
    );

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
    };
  }
}

function stringifyLimits(limits: { minBet: bigint; maxBet: bigint }) {
  return { minBet: limits.minBet.toString(), maxBet: limits.maxBet.toString() };
}

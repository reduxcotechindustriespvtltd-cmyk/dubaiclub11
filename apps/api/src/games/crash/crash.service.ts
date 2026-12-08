import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { BetStatus, CrashRound, CrashStatus, Prisma } from '@prisma/client';
import { ConfigService } from '@nestjs/config';
import {
  CRASH_BET_WINDOW_SECONDS,
  DEFAULT_CRASH_MAX_MULTIPLIER,
  crashPayout,
  crashPoint,
  multiplierAt,
  timeAtMultiplier,
  verifyChainLink,
} from '@gamezone/game-math';
import { PrismaService } from '../../prisma/prisma.service';
import { LedgerService } from '../../wallet/ledger.service';
import { GameConfigService } from '../game-config.service';
import { GameModeService } from '../game-mode.service';
import { CrashChainService } from './crash-chain.service';

/** Pause between a crash and the next betting window, so the result can be read. */
export const CRASH_INTERMISSION_SECONDS = 4;

export interface CrashSettlement {
  period: string;
  crashPoint: number;
  roundHash: string;
  winners: number;
  totalPaid: bigint;
}

@Injectable()
export class CrashService {
  private readonly logger = new Logger(CrashService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly ledger: LedgerService,
    private readonly gameConfig: GameConfigService,
    private readonly chain: CrashChainService,
    private readonly modes: GameModeService,
    private readonly config: ConfigService,
  ) {}

  /** The ceiling new rounds are created under. */
  private get maxMultiplier(): number {
    return this.config.get<number>('crashMaxMultiplier') ?? DEFAULT_CRASH_MAX_MULTIPLIER;
  }

  /**
   * Opens a betting window on the next round of the chain.
   *
   * The crash point is computed and stored now, before any bet is taken, because it is
   * already determined by the published chain — computing it later would not make it any
   * less fixed, and storing it up front means a crash mid-round cannot lose it.
   */
  async openRound(now = new Date()): Promise<CrashRound | null> {
    const next = await this.chain.takeNext();
    if (!next) {
      this.logger.error('The crash chain is exhausted; no further rounds can open');
      return null;
    }

    const period = `${now.toISOString().slice(0, 10).replace(/-/g, '')}C${String(next.index).padStart(8, '0')}`;

    return this.prisma.crashRound.create({
      data: {
        period,
        chainId: next.chain.id,
        chainIndex: next.index,
        roundHash: next.hash,
        salt: next.chain.salt,
        crashPoint: crashPoint(next.hash, next.chain.salt, this.maxMultiplier),
        // Written alongside, so a replay of this round uses this ceiling rather than
        // whatever is configured by the time somebody checks it.
        maxMultiplier: this.maxMultiplier,
        status: CrashStatus.BETTING,
        betsOpenAt: now,
      },
    });
  }

  async currentRound(): Promise<CrashRound | null> {
    return this.prisma.crashRound.findFirst({
      where: { status: { not: CrashStatus.SETTLED } },
      orderBy: { betsOpenAt: 'desc' },
    });
  }

  /**
   * The public shape of a round. A round that has not crashed yet NEVER exposes its crash
   * point or its hash — only that it is running.
   */
  publicRound(round: CrashRound, now = new Date()) {
    const revealed = round.status === CrashStatus.CRASHED || round.status === CrashStatus.SETTLED;
    const elapsedMs = round.startedAt ? now.getTime() - round.startedAt.getTime() : 0;

    return {
      period: round.period,
      status: round.status,
      betsOpenAt: round.betsOpenAt.toISOString(),
      startsAt: new Date(
        round.betsOpenAt.getTime() + CRASH_BET_WINDOW_SECONDS * 1000,
      ).toISOString(),
      startedAt: round.startedAt?.toISOString() ?? null,
      multiplier:
        round.status === CrashStatus.RUNNING
          ? multiplierAt(elapsedMs)
          : revealed
            ? round.crashPoint
            : 1,
      crashPoint: revealed ? round.crashPoint : null,
      roundHash: revealed ? round.roundHash : null,
      betCount: round.betCount,
      totalStaked: round.totalStaked.toString(),
    };
  }

  async placeBet(input: {
    userId: string;
    period: string;
    amount: bigint;
    autoCashOut?: number;
    now?: Date;
  }) {
    const now = input.now ?? new Date();
    const limits = await this.gameConfig.betLimits('crash');

    if (input.amount < limits.minBet || input.amount > limits.maxBet) {
      throw new BadRequestException(
        `Bets must be between ${limits.minBet} and ${limits.maxBet} Rupees`,
      );
    }
    if (input.autoCashOut !== undefined && input.autoCashOut < 1.01) {
      throw new BadRequestException('Auto cash-out must be at least 1.01x');
    }
    // No round reaches past the ceiling, so a target above it is a bet that cannot win.
    // Refused here rather than taken and never paid.
    if (input.autoCashOut !== undefined && input.autoCashOut > this.maxMultiplier) {
      throw new BadRequestException(
        `Rounds are capped at ${this.maxMultiplier}x, so auto cash-out cannot be higher`,
      );
    }
    if (!(await this.gameConfig.isEnabled('skyward'))) {
      throw new BadRequestException('That game is currently unavailable');
    }

    // Read before the round is touched, and written onto the bet below. Crossing the
    // trigger while this round is in the air must not change what this bet pays — the
    // player agreed to a rate when they placed it.
    const state = await this.modes.state(input.userId, now);
    const mode = this.modes.appliesTo('crash') ? state.mode : 'NORMAL';
    const rtp = this.modes.rtpFor('crash', mode);

    return this.prisma.$transaction(async (tx) => {
      const round = await tx.crashRound.findUnique({ where: { period: input.period } });
      if (!round) throw new NotFoundException('That round does not exist');
      if (round.status !== CrashStatus.BETTING) {
        throw new BadRequestException('Betting is closed for this round');
      }

      const existing = await tx.crashBet.findUnique({
        where: { roundId_userId: { roundId: round.id, userId: input.userId } },
      });
      if (existing) throw new BadRequestException('You already have a bet on this round');

      const bet = await tx.crashBet.create({
        data: {
          userId: input.userId,
          roundId: round.id,
          amount: input.amount,
          autoCashOut: input.autoCashOut ?? null,
          mode,
          rtp,
        },
      });

      const entry = await this.ledger.apply(tx, {
        userId: input.userId,
        delta: -input.amount,
        type: 'BET',
        idempotencyKey: `crash-bet:${bet.id}`,
        ref: `crash:${round.period}`,
      });

      await tx.crashRound.update({
        where: { id: round.id },
        data: { betCount: { increment: 1 }, totalStaked: { increment: input.amount } },
      });

      return { bet, balance: entry.balanceAfter };
    });
  }

  /**
   * Cashes a player out. The multiplier comes from the server's own clock, never from
   * anything the client sends, and a cash-out at or past the crash point is refused.
   */
  async cashOut(userId: string, period: string, now = new Date()) {
    return this.prisma.$transaction(async (tx) => {
      const round = await tx.crashRound.findUnique({ where: { period } });
      if (!round) throw new NotFoundException('That round does not exist');
      if (round.status !== CrashStatus.RUNNING || !round.startedAt) {
        throw new BadRequestException('That round is not running');
      }

      const bet = await tx.crashBet.findUnique({
        where: { roundId_userId: { roundId: round.id, userId } },
      });
      if (!bet) throw new NotFoundException('You have no bet on this round');
      if (bet.cashedOutAt !== null) throw new BadRequestException('You have already cashed out');

      const elapsedMs = now.getTime() - round.startedAt.getTime();
      const multiplier = multiplierAt(elapsedMs);

      if (multiplier > (round.crashPoint as number)) {
        throw new BadRequestException('Too late — the round already crashed');
      }

      await tx.crashBet.update({
        where: { id: bet.id },
        data: { cashedOutAt: multiplier, cashedOutAtMs: Math.round(elapsedMs) },
      });

      return { multiplier, betId: bet.id };
    });
  }

  /** Marks the round as crashed. Bets are paid in settle(). */
  async crashRound(period: string, now = new Date()): Promise<void> {
    await this.prisma.crashRound.updateMany({
      where: { period, status: CrashStatus.RUNNING },
      data: { status: CrashStatus.CRASHED, crashedAt: now },
    });
  }

  async startRound(period: string, now = new Date()): Promise<void> {
    await this.prisma.crashRound.updateMany({
      where: { period, status: CrashStatus.BETTING },
      data: { status: CrashStatus.RUNNING, startedAt: now },
    });
  }

  /**
   * Settles every bet on a crashed round in one transaction. Auto-cash-outs that the round
   * reached are honoured here even if the player closed the app, and each payout carries
   * the key `crash-win:<betId>` so a retry cannot pay twice.
   */
  async settle(period: string): Promise<CrashSettlement | null> {
    const round = await this.prisma.crashRound.findUnique({ where: { period } });
    if (!round) return null;
    if (round.status === CrashStatus.SETTLED) {
      return {
        period: round.period,
        crashPoint: round.crashPoint as number,
        roundHash: round.roundHash,
        winners: 0,
        totalPaid: round.totalPaid,
      };
    }

    const point = round.crashPoint as number;

    return this.prisma.$transaction(
      async (tx) => {
        const bets = await tx.crashBet.findMany({
          where: { roundId: round.id, status: BetStatus.PLACED },
        });

        const credits = [];
        let totalPaid = 0n;

        for (const bet of bets) {
          // A manual cash-out already has its multiplier stamped; an untouched bet still
          // wins if its auto-cash-out target was below the crash point.
          const manual = bet.cashedOutAt;
          const auto =
            manual === null && bet.autoCashOut !== null && bet.autoCashOut <= point
              ? bet.autoCashOut
              : null;
          const multiplier = manual ?? auto;

          const payout =
            multiplier === null
              ? 0n
              : crashPayout(
                  bet.amount,
                  point,
                  {
                    multiplier,
                    atMs: bet.cashedOutAtMs ?? Math.round(timeAtMultiplier(multiplier)),
                  },
                  // The rate recorded when this bet was placed. Never today's setting:
                  // a configuration change must not reprice a round already in flight.
                  bet.rtp ?? undefined,
                );

          if (payout > 0n) {
            totalPaid += payout;
            credits.push({
              userId: bet.userId,
              delta: payout,
              type: 'WIN' as const,
              idempotencyKey: `crash-win:${bet.id}`,
              ref: `crash:${round.period}`,
            });
          }

          await tx.crashBet.update({
            where: { id: bet.id },
            data: {
              cashedOutAt: multiplier,
              payout,
              status: payout > 0n ? BetStatus.WON : BetStatus.LOST,
              settledAt: new Date(),
            },
          });
        }

        await this.ledger.applyMany(tx, credits);

        await tx.crashRound.update({
          where: { id: round.id },
          data: {
            status: CrashStatus.SETTLED,
            settledAt: new Date(),
            totalPaid: { increment: totalPaid },
          },
        });

        return {
          period: round.period,
          crashPoint: point,
          roundHash: round.roundHash,
          winners: credits.length,
          totalPaid,
        };
      },
      { timeout: 120_000, maxWait: 30_000 },
    );
  }

  async history(take = 30) {
    const rounds = await this.prisma.crashRound.findMany({
      where: { status: CrashStatus.SETTLED },
      orderBy: { betsOpenAt: 'desc' },
      take: Math.min(take, 100),
    });
    return rounds.map((round) => ({
      period: round.period,
      crashPoint: round.crashPoint,
      roundHash: round.roundHash,
      crashedAt: round.crashedAt?.toISOString() ?? null,
    }));
  }

  async myBets(userId: string, take = 30) {
    const bets = await this.prisma.crashBet.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: Math.min(take, 100),
      include: { round: { select: { period: true, crashPoint: true, status: true } } },
    });

    return bets.map((bet) => ({
      id: bet.id,
      period: bet.round.period,
      amount: bet.amount.toString(),
      autoCashOut: bet.autoCashOut,
      cashedOutAt: bet.cashedOutAt,
      payout: bet.payout.toString(),
      status: bet.status,
      crashPoint: bet.round.status === CrashStatus.SETTLED ? bet.round.crashPoint : null,
      createdAt: bet.createdAt.toISOString(),
    }));
  }

  /** Recomputes a settled round and checks it links back to the one before it. */
  /**
   * The proof for a round, and — for a signed-in player — the record of their own bet.
   *
   * The round half is public and identical for everybody: one crash point, one chain
   * link. The difficulty half is per bet, because that is the only part of crash that
   * difficulty touches, so it is attached to the caller's own row rather than to the
   * round everyone shares.
   */
  async verify(period: string, userId?: string) {
    const round = await this.prisma.crashRound.findUnique({ where: { period } });
    if (!round) throw new NotFoundException('That round does not exist');
    if (round.status !== CrashStatus.SETTLED && round.status !== CrashStatus.CRASHED) {
      throw new BadRequestException('This round has not finished yet');
    }

    // The round played immediately before this one sits one higher in the chain.
    const previous = await this.prisma.crashRound.findFirst({
      where: { chainId: round.chainId, chainIndex: round.chainIndex + 1 },
    });

    return {
      period: round.period,
      roundHash: round.roundHash,
      salt: round.salt,
      chainIndex: round.chainIndex,
      storedCrashPoint: round.crashPoint,
      // Rounds played before the ceiling existed have none, and are replayed uncapped —
      // which is how they were actually drawn.
      maxMultiplier: round.maxMultiplier,
      recomputedCrashPoint: crashPoint(
        round.roundHash,
        round.salt,
        round.maxMultiplier ?? Infinity,
      ),
      matches:
        crashPoint(round.roundHash, round.salt, round.maxMultiplier ?? Infinity) ===
        round.crashPoint,
      previousRoundHash: previous?.roundHash ?? null,
      chainLinkValid: previous ? verifyChainLink(round.roundHash, previous.roundHash) : null,
      yourBet: userId ? await this.betRecord(round.id, userId) : null,
    };
  }

  /** The caller's own bet on a round: what it paid, and the rate it was priced at. */
  private async betRecord(roundId: string, userId: string) {
    const bet = await this.prisma.crashBet.findUnique({
      where: { roundId_userId: { roundId, userId } },
      select: { amount: true, cashedOutAt: true, payout: true, mode: true, rtp: true },
    });
    if (!bet) return null;
    return {
      amount: bet.amount.toString(),
      cashedOutAt: bet.cashedOutAt,
      payout: bet.payout.toString(),
      // Stamped when the bet was placed, so it is what this bet was actually settled at
      // even if the configured rate has changed since.
      mode: bet.mode,
      rtp: bet.rtp,
    };
  }
}

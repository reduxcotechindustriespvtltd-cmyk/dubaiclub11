import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { BetStatus, ColourMode, Prisma, RoundStatus } from '@prisma/client';
import {
  colourPayout,
  colourResult,
  createCommitment,
  kindForPick,
  roundWindowAt,
  verifyCommitment,
  type ColourPayouts,
  type ColourPick,
  type RoundWindow,
} from '@gamezone/game-math';
import { PrismaService } from '../../prisma/prisma.service';
import { LedgerService } from '../../wallet/ledger.service';
import { GameConfigService } from '../game-config.service';
import { MODE_TO_SLUG } from './colour.types';

export interface SettlementSummary {
  period: string;
  mode: ColourMode;
  digit: number;
  seed: string;
  winners: number;
  totalPaid: bigint;
}

@Injectable()
export class ColourService {
  private readonly logger = new Logger(ColourService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly ledger: LedgerService,
    private readonly gameConfig: GameConfigService,
  ) {}

  /**
   * Opens the round covering `window` if it does not exist yet.
   *
   * The seed is generated here and only its SHA-256 is stored in a readable field until
   * settlement, and the payout table in force is copied onto the round, so a later config
   * change cannot alter how an already-open round pays.
   */
  async openRound(window: RoundWindow, mode: ColourMode) {
    const existing = await this.prisma.round.findUnique({ where: { period: window.period } });
    if (existing) return existing;

    const { seed, seedHash } = createCommitment();
    const payouts = await this.gameConfig.colourPayouts();

    try {
      return await this.prisma.round.create({
        data: {
          mode,
          period: window.period,
          startsAt: window.startsAt,
          locksAt: window.locksAt,
          endsAt: window.endsAt,
          seedHash,
          // Held back from every read path until the round settles; see publicRound().
          seed,
          payouts: payouts as unknown as Prisma.InputJsonValue,
          status: RoundStatus.OPEN,
        },
      });
    } catch (error) {
      // Another process opened the same round first; theirs is the real one.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        return this.prisma.round.findUniqueOrThrow({ where: { period: window.period } });
      }
      throw error;
    }
  }

  /**
   * Places a bet. Every limit is checked here, on the server: the UI's copy of the rules
   * is a convenience, never the authority.
   */
  async placeBet(input: {
    userId: string;
    mode: ColourMode;
    period: string;
    pick: ColourPick;
    amount: bigint;
    now?: Date;
  }) {
    const now = input.now ?? new Date();
    const limits = await this.gameConfig.betLimits('colour');

    if (input.amount < limits.minBet || input.amount > limits.maxBet) {
      throw new BadRequestException(
        `Bets must be between ${limits.minBet} and ${limits.maxBet} Rupees`,
      );
    }
    if (!(await this.gameConfig.isEnabled(`colour-${MODE_TO_SLUG[input.mode]}`))) {
      throw new BadRequestException('That game is currently unavailable');
    }

    return this.prisma.$transaction(async (tx) => {
      const round = await tx.round.findUnique({ where: { period: input.period } });
      if (!round) throw new NotFoundException('That round does not exist');
      if (round.mode !== input.mode) throw new BadRequestException('Round and mode do not match');
      if (round.status !== RoundStatus.OPEN) {
        throw new BadRequestException('Betting is closed for this round');
      }
      if (now >= round.locksAt) throw new BadRequestException('Betting is closed for this round');

      const bet = await tx.bet.create({
        data: {
          userId: input.userId,
          roundId: round.id,
          kind: kindForPick(input.pick),
          pick: input.pick,
          amount: input.amount,
        },
      });

      const entry = await this.ledger.apply(tx, {
        userId: input.userId,
        delta: -input.amount,
        type: 'BET',
        idempotencyKey: `bet:${bet.id}`,
        ref: `colour:${round.period}`,
      });

      await tx.round.update({
        where: { id: round.id },
        data: {
          betCount: { increment: 1 },
          totalStaked: { increment: input.amount },
        },
      });

      return { bet, balance: entry.balanceAfter, round };
    });
  }

  /**
   * Settles a round in a single transaction: reveal the seed, derive the digit, pay every
   * winner, mark the bets and mark the round SETTLED. Either all of that happens or none
   * of it does, so a crash mid-settlement leaves the round to be retried intact.
   *
   * Safe to call more than once — an already-settled round returns its stored result, and
   * each payout carries the idempotency key `win:<betId>`.
   */
  async settleRound(period: string): Promise<SettlementSummary | null> {
    const round = await this.prisma.round.findUnique({ where: { period } });
    if (!round) return null;

    const digit = colourResult(round.seed as string, round.period);
    const payouts = round.payouts as unknown as ColourPayouts;

    if (round.status === RoundStatus.SETTLED) {
      return {
        period: round.period,
        mode: round.mode,
        digit: round.result as number,
        seed: round.seed as string,
        winners: 0,
        totalPaid: round.totalPaid,
      };
    }

    return this.prisma.$transaction(
      async (tx) => {
        const bets = await tx.bet.findMany({
          where: { roundId: round.id, status: BetStatus.PLACED },
        });

        const credits = [];
        let totalPaid = 0n;
        for (const bet of bets) {
          const payout = colourPayout(bet.pick as ColourPick, digit.digit, bet.amount, payouts);
          if (payout > 0n) {
            totalPaid += payout;
            credits.push({
              userId: bet.userId,
              delta: payout,
              type: 'WIN' as const,
              idempotencyKey: `win:${bet.id}`,
              ref: `colour:${round.period}`,
            });
          }
          await tx.bet.update({
            where: { id: bet.id },
            data: {
              payout,
              multiplier: bet.amount > 0n ? Number(payout) / Number(bet.amount) : 0,
              status: payout > 0n ? BetStatus.WON : BetStatus.LOST,
              settledAt: new Date(),
            },
          });
        }

        await this.ledger.applyMany(tx, credits);

        await tx.round.update({
          where: { id: round.id },
          data: {
            result: digit.digit,
            status: RoundStatus.SETTLED,
            settledAt: new Date(),
            totalPaid: { increment: totalPaid },
          },
        });

        return {
          period: round.period,
          mode: round.mode,
          digit: digit.digit,
          seed: round.seed as string,
          winners: credits.length,
          totalPaid,
        };
      },
      { timeout: 120_000, maxWait: 30_000 },
    );
  }

  async lockRound(period: string): Promise<void> {
    await this.prisma.round.updateMany({
      where: { period, status: RoundStatus.OPEN },
      data: { status: RoundStatus.LOCKED },
    });
  }

  /**
   * The public shape of a round. An unsettled round NEVER exposes its seed — only the
   * hash it was committed to.
   */
  publicRound(round: {
    period: string;
    mode: ColourMode;
    startsAt: Date;
    locksAt: Date;
    endsAt: Date;
    seedHash: string;
    seed: string | null;
    result: number | null;
    status: RoundStatus;
  }) {
    const settled = round.status === RoundStatus.SETTLED;
    return {
      period: round.period,
      mode: MODE_TO_SLUG[round.mode],
      startsAt: round.startsAt.toISOString(),
      locksAt: round.locksAt.toISOString(),
      endsAt: round.endsAt.toISOString(),
      seedHash: round.seedHash,
      seed: settled ? round.seed : null,
      result: settled ? round.result : null,
      status: round.status,
    };
  }

  async currentRound(mode: ColourMode, now = new Date()) {
    const window = roundWindowAt(MODE_TO_SLUG[mode], now);
    const round = await this.prisma.round.findUnique({ where: { period: window.period } });
    return round ? this.publicRound(round) : null;
  }

  async recentRounds(mode: ColourMode, take = 20) {
    const rounds = await this.prisma.round.findMany({
      where: { mode, status: RoundStatus.SETTLED },
      orderBy: { startsAt: 'desc' },
      take: Math.min(take, 100),
    });
    return rounds.map((round) => this.publicRound(round));
  }

  async myBets(userId: string, options: { mode?: ColourMode; take?: number } = {}) {
    const bets = await this.prisma.bet.findMany({
      where: { userId, ...(options.mode ? { round: { mode: options.mode } } : {}) },
      orderBy: { createdAt: 'desc' },
      take: Math.min(options.take ?? 30, 100),
      include: { round: { select: { period: true, result: true, status: true } } },
    });

    return bets.map((bet) => ({
      id: bet.id,
      period: bet.round.period,
      pick: bet.pick,
      amount: bet.amount.toString(),
      payout: bet.payout.toString(),
      status: bet.status,
      result: bet.round.status === RoundStatus.SETTLED ? bet.round.result : null,
      createdAt: bet.createdAt.toISOString(),
    }));
  }

  /**
   * Re-derives a settled round from its published seed. Anyone can run the same check in
   * their browser on the verification page; this endpoint just makes it one click.
   */
  async verify(period: string) {
    const round = await this.prisma.round.findUnique({ where: { period } });
    if (!round) throw new NotFoundException('That round does not exist');
    if (round.status !== RoundStatus.SETTLED) {
      throw new BadRequestException('This round has not been revealed yet');
    }

    const seed = round.seed as string;
    const recomputed = colourResult(seed, round.period);

    return {
      period: round.period,
      seed,
      seedHash: round.seedHash,
      hashMatches: verifyCommitment(seed, round.seedHash),
      storedResult: round.result,
      recomputedResult: recomputed.digit,
      matches: recomputed.digit === round.result,
      colours: recomputed.colours,
      size: recomputed.size,
      payouts: round.payouts,
    };
  }
}

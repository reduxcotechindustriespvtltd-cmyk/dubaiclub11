import { Injectable, Logger } from '@nestjs/common';
import { LedgerEntry, LedgerType, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  ApplyLedgerInput,
  InsufficientBalanceError,
  LedgerUserNotFoundError,
  MissingAdjustmentReasonError,
  TransactionClient,
} from './ledger.types';

/**
 * The only component in the system that may change a coin balance.
 *
 * Every movement is an append-only LedgerEntry, and `User.balance` is only ever written
 * here as a cache of the running total. Nothing else in the codebase writes to
 * `User.balance` — a nightly job re-derives it from the ledger and reports any drift.
 */
@Injectable()
export class LedgerService {
  private readonly logger = new Logger(LedgerService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Applies one coin movement inside the caller's transaction.
   *
   * The user row is locked with SELECT ... FOR UPDATE first, so concurrent bets on the
   * same account serialise and a balance can never be read stale or driven below zero.
   * Supplying an idempotency key that has already been used returns the original entry
   * untouched, which makes settlement and reward claims safe to retry.
   */
  async apply(tx: TransactionClient, input: ApplyLedgerInput): Promise<LedgerEntry> {
    const { userId, delta, type, idempotencyKey } = input;

    if (type === LedgerType.ADMIN_ADJUST && !input.reason?.trim()) {
      throw new MissingAdjustmentReasonError();
    }

    const existing = await tx.ledgerEntry.findUnique({ where: { idempotencyKey } });
    if (existing) return existing;

    // Lock the balance for the rest of the transaction.
    const locked = await tx.$queryRaw<Array<{ balance: bigint }>>`
      SELECT balance FROM "User" WHERE id = ${userId} FOR UPDATE
    `;
    const current = locked[0]?.balance;
    if (current === undefined) throw new LedgerUserNotFoundError(userId);

    const next = current + delta;
    if (next < 0n) throw new InsufficientBalanceError(userId, current, delta);

    try {
      const entry = await tx.ledgerEntry.create({
        data: {
          userId,
          type,
          amount: delta,
          balanceAfter: next,
          idempotencyKey,
          ref: input.ref ?? null,
          reason: input.reason ?? null,
          createdById: input.createdById ?? null,
        },
      });
      await tx.user.update({ where: { id: userId }, data: { balance: next } });
      return entry;
    } catch (error) {
      // Another transaction won the race on the same key; its entry is the real one.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        const winner = await tx.ledgerEntry.findUnique({ where: { idempotencyKey } });
        if (winner) return winner;
      }
      throw error;
    }
  }

  /** Runs `apply` in its own transaction, for callers that have no transaction of their own. */
  async applyStandalone(input: ApplyLedgerInput): Promise<LedgerEntry> {
    return this.prisma.$transaction((tx) => this.apply(tx, input));
  }

  /**
   * Moves Rupees for several users atomically — used when settling a round, so either
   * every winner is paid or none are and the round stays unsettled for the next attempt.
   */
  async applyMany(tx: TransactionClient, inputs: ApplyLedgerInput[]): Promise<LedgerEntry[]> {
    const entries: LedgerEntry[] = [];
    // Ordered by user id so two concurrent batches can never deadlock on the row locks.
    const ordered = [...inputs].sort((a, b) => a.userId.localeCompare(b.userId));
    for (const input of ordered) entries.push(await this.apply(tx, input));
    return entries;
  }

  async balanceOf(userId: string): Promise<bigint> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { balance: true },
    });
    if (!user) throw new LedgerUserNotFoundError(userId);
    return user.balance;
  }

  /** The authoritative balance: the sum of the ledger, not the cached column. */
  async derivedBalanceOf(userId: string): Promise<bigint> {
    const result = await this.prisma.ledgerEntry.aggregate({
      where: { userId },
      _sum: { amount: true },
    });
    return result._sum.amount ?? 0n;
  }

  async history(
    userId: string,
    options: { take?: number; cursor?: string; type?: LedgerType } = {},
  ): Promise<LedgerEntry[]> {
    const take = Math.min(options.take ?? 50, 200);
    return this.prisma.ledgerEntry.findMany({
      where: { userId, ...(options.type ? { type: options.type } : {}) },
      orderBy: { createdAt: 'desc' },
      take,
      ...(options.cursor ? { cursor: { id: options.cursor }, skip: 1 } : {}),
    });
  }

  /**
   * Re-derives every balance from the ledger and records the ones that disagree with the
   * cached column. Returns the mismatches so the nightly job can surface them in the
   * admin dashboard. It reports; it never silently "fixes" a balance.
   */
  async reconcile(): Promise<Array<{ userId: string; cachedBalance: bigint; ledgerSum: bigint }>> {
    const rows = await this.prisma.$queryRaw<
      Array<{ userId: string; cachedBalance: bigint; ledgerSum: bigint | null }>
    >`
      SELECT u.id AS "userId",
             u.balance AS "cachedBalance",
             -- SUM() over a bigint column returns NUMERIC; cast back so the driver
             -- hands us a BigInt rather than a Decimal.
             COALESCE(SUM(l.amount), 0)::bigint AS "ledgerSum"
      FROM "User" u
      LEFT JOIN "LedgerEntry" l ON l."userId" = u.id
      GROUP BY u.id, u.balance
      HAVING u.balance <> COALESCE(SUM(l.amount), 0)
    `;

    const mismatches = rows.map((row) => ({
      userId: row.userId,
      cachedBalance: row.cachedBalance,
      ledgerSum: row.ledgerSum ?? 0n,
    }));

    if (mismatches.length > 0) {
      this.logger.error(`Ledger reconciliation found ${mismatches.length} mismatched balance(s)`);
      await this.prisma.ledgerCheck.createMany({ data: mismatches });
    }

    return mismatches;
  }
}

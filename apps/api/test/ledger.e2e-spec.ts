import { PrismaClient } from '@prisma/client';
import { LedgerService } from '../src/wallet/ledger.service';
import { PrismaService } from '../src/prisma/prisma.service';
import {
  InsufficientBalanceError,
  LedgerUserNotFoundError,
  MissingAdjustmentReasonError,
} from '../src/wallet/ledger.types';
import {
  cachedBalance,
  createPlayer,
  ledgerSum,
  resetDatabase,
  testPrisma,
} from './helpers/db';

describe('coin ledger', () => {
  let prisma: PrismaClient;
  let ledger: LedgerService;

  beforeAll(async () => {
    prisma = testPrisma();
    await prisma.$connect();
    await resetDatabase(prisma);
    ledger = new LedgerService(prisma as unknown as PrismaService);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('records a credit and moves the cached balance with it', async () => {
    const player = await createPlayer(prisma);

    const entry = await prisma.$transaction((tx) =>
      ledger.apply(tx, {
        userId: player.id,
        delta: 1_000n,
        type: 'SIGNUP_BONUS',
        idempotencyKey: `signup:${player.id}`,
      }),
    );

    expect(entry.amount).toBe(1_000n);
    expect(entry.balanceAfter).toBe(1_000n);
    expect(await cachedBalance(prisma, player.id)).toBe(1_000n);
    expect(await ledgerSum(prisma, player.id)).toBe(1_000n);
  });

  it('refuses to take a balance below zero', async () => {
    const player = await createPlayer(prisma, 100n);

    await expect(
      prisma.$transaction((tx) =>
        ledger.apply(tx, {
          userId: player.id,
          delta: -101n,
          type: 'BET',
          idempotencyKey: `bet:${player.id}:over`,
        }),
      ),
    ).rejects.toBeInstanceOf(InsufficientBalanceError);

    expect(await cachedBalance(prisma, player.id)).toBe(100n);
    expect(await prisma.ledgerEntry.count({ where: { userId: player.id, type: 'BET' } })).toBe(0);
  });

  it('allows a balance of exactly zero', async () => {
    const player = await createPlayer(prisma, 100n);

    const entry = await prisma.$transaction((tx) =>
      ledger.apply(tx, {
        userId: player.id,
        delta: -100n,
        type: 'BET',
        idempotencyKey: `bet:${player.id}:all-in`,
      }),
    );

    expect(entry.balanceAfter).toBe(0n);
    expect(await cachedBalance(prisma, player.id)).toBe(0n);
  });

  it('returns the original entry when an idempotency key is replayed', async () => {
    const player = await createPlayer(prisma, 500n);
    const key = `win:${player.id}:replay`;

    const first = await prisma.$transaction((tx) =>
      ledger.apply(tx, { userId: player.id, delta: 200n, type: 'WIN', idempotencyKey: key }),
    );
    const second = await prisma.$transaction((tx) =>
      ledger.apply(tx, { userId: player.id, delta: 200n, type: 'WIN', idempotencyKey: key }),
    );

    expect(second.id).toBe(first.id);
    expect(await cachedBalance(prisma, player.id)).toBe(700n);
    expect(await ledgerSum(prisma, player.id)).toBe(700n);
  });

  it('does not double-credit when the same settlement is replayed concurrently', async () => {
    const player = await createPlayer(prisma, 0n);
    const key = `win:${player.id}:concurrent`;

    const results = await Promise.allSettled(
      Array.from({ length: 20 }, () =>
        prisma.$transaction((tx) =>
          ledger.apply(tx, { userId: player.id, delta: 50n, type: 'WIN', idempotencyKey: key }),
        ),
      ),
    );

    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    expect(fulfilled.length).toBeGreaterThan(0);
    expect(await prisma.ledgerEntry.count({ where: { idempotencyKey: key } })).toBe(1);
    expect(await cachedBalance(prisma, player.id)).toBe(50n);
    expect(await ledgerSum(prisma, player.id)).toBe(50n);
  });

  it('keeps the balance exact under 500 parallel bets on one account', async () => {
    const stake = 10n;
    const bets = 500;
    const starting = 2_000n; // Only 200 of the 500 bets can be afforded.
    const player = await createPlayer(prisma, starting);

    const results = await Promise.allSettled(
      Array.from({ length: bets }, (_, i) =>
        prisma.$transaction(
          (tx) =>
            ledger.apply(tx, {
              userId: player.id,
              delta: -stake,
              type: 'BET',
              idempotencyKey: `bet:${player.id}:${i}`,
              ref: `load-test:${i}`,
            }),
          { timeout: 30_000 },
        ),
      ),
    );

    const accepted = results.filter((r) => r.status === 'fulfilled').length;
    const rejected = results.filter(
      (r) => r.status === 'rejected' && r.reason instanceof InsufficientBalanceError,
    ).length;
    const other = results.filter(
      (r) => r.status === 'rejected' && !(r.reason instanceof InsufficientBalanceError),
    );

    expect(other).toEqual([]);
    expect(accepted).toBe(Number(starting / stake));
    expect(accepted + rejected).toBe(bets);

    const cached = await cachedBalance(prisma, player.id);
    const sum = await ledgerSum(prisma, player.id);
    expect(cached).toBe(0n);
    expect(cached).toBe(sum);
    expect(cached).toBeGreaterThanOrEqual(0n);

    const betCount = await prisma.ledgerEntry.count({
      where: { userId: player.id, type: 'BET' },
    });
    expect(betCount).toBe(accepted);
  });

  it('keeps balanceAfter consistent with the running total', async () => {
    const player = await createPlayer(prisma, 0n);
    const moves: bigint[] = [100n, -40n, 250n, -310n, 5n];

    for (const [index, delta] of moves.entries()) {
      await prisma.$transaction((tx) =>
        ledger.apply(tx, {
          userId: player.id,
          delta,
          type: delta > 0n ? 'WIN' : 'BET',
          idempotencyKey: `seq:${player.id}:${index}`,
        }),
      );
    }

    const entries = await prisma.ledgerEntry.findMany({
      where: { userId: player.id },
      orderBy: { createdAt: 'asc' },
    });

    let running = 0n;
    for (const entry of entries) {
      running += entry.amount;
      expect(entry.balanceAfter).toBe(running);
    }
    expect(await cachedBalance(prisma, player.id)).toBe(running);
  });

  it('requires a reason for an admin adjustment', async () => {
    const player = await createPlayer(prisma, 0n);

    await expect(
      prisma.$transaction((tx) =>
        ledger.apply(tx, {
          userId: player.id,
          delta: 500n,
          type: 'ADMIN_ADJUST',
          idempotencyKey: `adjust:${player.id}:1`,
        }),
      ),
    ).rejects.toBeInstanceOf(MissingAdjustmentReasonError);

    const entry = await prisma.$transaction((tx) =>
      ledger.apply(tx, {
        userId: player.id,
        delta: 500n,
        type: 'ADMIN_ADJUST',
        idempotencyKey: `adjust:${player.id}:2`,
        reason: 'Support goodwill after a failed round',
      }),
    );
    expect(entry.reason).toBe('Support goodwill after a failed round');
  });

  it('rejects a movement for an unknown user', async () => {
    await expect(
      prisma.$transaction((tx) =>
        ledger.apply(tx, {
          userId: 'does-not-exist',
          delta: 10n,
          type: 'WIN',
          idempotencyKey: 'ghost:1',
        }),
      ),
    ).rejects.toBeInstanceOf(LedgerUserNotFoundError);
  });

  it('rolls the whole batch back when one payout in it cannot be applied', async () => {
    const winner = await createPlayer(prisma, 0n);
    const broke = await createPlayer(prisma, 0n);

    await expect(
      prisma.$transaction((tx) =>
        ledger.applyMany(tx, [
          { userId: winner.id, delta: 100n, type: 'WIN', idempotencyKey: `batch:${winner.id}` },
          { userId: broke.id, delta: -100n, type: 'BET', idempotencyKey: `batch:${broke.id}` },
        ]),
      ),
    ).rejects.toBeInstanceOf(InsufficientBalanceError);

    expect(await cachedBalance(prisma, winner.id)).toBe(0n);
    expect(await ledgerSum(prisma, winner.id)).toBe(0n);
  });

  it('reports a cached balance that drifts from the ledger instead of hiding it', async () => {
    const player = await createPlayer(prisma, 300n);

    // Simulate corruption that could only come from outside the ledger service.
    await prisma.user.update({ where: { id: player.id }, data: { balance: 999n } });

    const mismatches = await ledger.reconcile();
    const mine = mismatches.find((m) => m.userId === player.id);

    expect(mine).toEqual({ userId: player.id, cachedBalance: 999n, ledgerSum: 300n });
    expect(await prisma.ledgerCheck.count({ where: { userId: player.id } })).toBe(1);
  });
});

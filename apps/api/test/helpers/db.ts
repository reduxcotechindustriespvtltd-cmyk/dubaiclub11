import { PrismaClient } from '@prisma/client';
import { randomBytes } from 'node:crypto';
import type { CacheService } from '../../src/common/redis/cache.service';

export const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  'postgresql://gamezone:gamezone@localhost:5433/gamezone_test?schema=public';

export function testPrisma(): PrismaClient {
  return new PrismaClient({ datasources: { db: { url: TEST_DATABASE_URL } } });
}

/** Creates a player with a starting balance written as a ledger entry, never by hand. */
export async function createPlayer(
  prisma: PrismaClient,
  startingBalance = 0n,
): Promise<{ id: string; username: string }> {
  const suffix = randomBytes(6).toString('hex');
  const user = await prisma.user.create({
    data: {
      username: `player_${suffix}`,
      passwordHash: 'not-a-real-hash',
      referralCode: suffix.toUpperCase(),
    },
  });

  if (startingBalance > 0n) {
    await prisma.$transaction(async (tx) => {
      await tx.ledgerEntry.create({
        data: {
          userId: user.id,
          type: 'SIGNUP_BONUS',
          amount: startingBalance,
          balanceAfter: startingBalance,
          idempotencyKey: `seed:${user.id}`,
        },
      });
      await tx.user.update({ where: { id: user.id }, data: { balance: startingBalance } });
    });
  }

  return { id: user.id, username: user.username };
}

export async function ledgerSum(prisma: PrismaClient, userId: string): Promise<bigint> {
  const result = await prisma.ledgerEntry.aggregate({
    where: { userId },
    _sum: { amount: true },
  });
  return result._sum.amount ?? 0n;
}

export async function cachedBalance(prisma: PrismaClient, userId: string): Promise<bigint> {
  const user = await prisma.user.findUniqueOrThrow({
    where: { id: userId },
    select: { balance: true },
  });
  return user.balance;
}

/**
 * Empties the test database. The reconciliation test inspects every user, so leftovers
 * from a previous run would make it non-deterministic.
 */
export async function resetDatabase(prisma: PrismaClient): Promise<void> {
  await prisma.$executeRawUnsafe(
    'TRUNCATE TABLE "LedgerCheck", "LedgerEntry", "RefreshToken", "User" RESTART IDENTITY CASCADE',
  );
}

/**
 * A cache that does not cache.
 *
 * The services take a CacheService so a hundred thousand players do not become a hundred
 * thousand identical queries. A test wants the opposite: every assertion should see what
 * is in the database right now, not what was true a moment ago. This stands in for the
 * real one and simply calls the loader every time.
 */
export function passthroughCache(): CacheService {
  return {
    wrap: <T>(_key: string, _ttl: number, load: () => Promise<T>) => load(),
    get: async () => undefined,
    set: async () => undefined,
    invalidate: async () => undefined,
  } as unknown as CacheService;
}

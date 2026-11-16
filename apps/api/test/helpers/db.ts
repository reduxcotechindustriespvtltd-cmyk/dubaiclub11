import { PrismaClient } from '@prisma/client';
import { randomBytes } from 'node:crypto';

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

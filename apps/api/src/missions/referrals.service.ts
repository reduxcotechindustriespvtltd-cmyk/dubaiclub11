import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

/**
 * Referrals pay Rupees to both sides, once, at signup. There is nothing to claim later and
 * no way to convert a referral into anything but Rupees.
 *
 * Abuse control is deliberately plain: the same device or IP creating accounts in a row is
 * flagged for an admin to look at, not silently blocked. A wrong automatic block is worse
 * than a human reading a list.
 */
@Injectable()
export class ReferralsService {
  constructor(private readonly prisma: PrismaService) {}

  async summary(userId: string) {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { referralCode: true },
    });

    const [referrals, earned] = await Promise.all([
      this.prisma.user.findMany({
        where: { referredById: userId },
        orderBy: { createdAt: 'desc' },
        take: 100,
        select: { username: true, createdAt: true },
      }),
      this.prisma.ledgerEntry.aggregate({
        where: { userId, type: 'REFERRAL' },
        _sum: { amount: true },
      }),
    ]);

    return {
      referralCode: user.referralCode,
      totalReferred: referrals.length,
      RupeesEarned: (earned._sum.amount ?? 0n).toString(),
      referrals: referrals.map((referral) => ({
        username: referral.username,
        joinedAt: referral.createdAt.toISOString(),
      })),
    };
  }

  /**
   * Accounts that share a device fingerprint or IP with several others. Surfaced in the
   * admin dashboard for a human to judge.
   */
  async suspectedMultiAccounts(limit = 50) {
    const byFingerprint = await this.prisma.$queryRaw<
      Array<{ key: string; accounts: bigint }>
    >`
      SELECT "deviceFingerprint" AS key, COUNT(*) AS accounts
      FROM "User"
      WHERE "deviceFingerprint" IS NOT NULL
      GROUP BY "deviceFingerprint"
      HAVING COUNT(*) > 2
      ORDER BY COUNT(*) DESC
      LIMIT ${limit}
    `;

    const byIp = await this.prisma.$queryRaw<Array<{ key: string; accounts: bigint }>>`
      SELECT "lastSeenIp" AS key, COUNT(*) AS accounts
      FROM "User"
      WHERE "lastSeenIp" IS NOT NULL
      GROUP BY "lastSeenIp"
      HAVING COUNT(*) > 5
      ORDER BY COUNT(*) DESC
      LIMIT ${limit}
    `;

    return {
      byDevice: byFingerprint.map((row) => ({ key: row.key, accounts: Number(row.accounts) })),
      byIp: byIp.map((row) => ({ key: row.key, accounts: Number(row.accounts) })),
    };
  }
}

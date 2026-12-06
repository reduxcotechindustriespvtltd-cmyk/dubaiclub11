import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CacheService } from '../common/redis/cache.service';

export type LeaderboardWindow = 'daily' | 'weekly';

export interface LeaderboardRow {
  rank: number;
  username: string;
  displayName: string | null;
  avatarUrl: string | null;
  RupeesWon: string;
}

/**
 * Leaderboards rank by Rupees won in the window, read straight from the ledger.
 *
 * "Won" means WIN entries only — bonuses, the faucet and mission rewards are not play, so
 * they do not count. Blocked accounts are excluded.
 */
@Injectable()
export class LeaderboardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: CacheService,
  ) {}

  private since(window: LeaderboardWindow, at = new Date()): Date {
    if (window === 'daily') {
      return new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth(), at.getUTCDate()));
    }
    const dayNumber = (at.getUTCDay() + 6) % 7;
    return new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth(), at.getUTCDate() - dayNumber));
  }

  /**
   * Cached for half a minute. The query groups every WIN entry in the window, which is
   * the one read whose cost grows with how busy the day has been — exactly the read that
   * must not run once per visitor. Half a minute is invisible on a board of this kind.
   */
  async top(window: LeaderboardWindow, limit = 50, at = new Date()): Promise<LeaderboardRow[]> {
    return this.cache.wrap(`leaderboard:${window}:${limit}`, 30, () =>
      this.load(window, limit, at),
    );
  }

  private async load(
    window: LeaderboardWindow,
    limit: number,
    at: Date,
  ): Promise<LeaderboardRow[]> {
    const since = this.since(window, at);

    const rows = await this.prisma.$queryRaw<
      Array<{
        username: string;
        displayName: string | null;
        avatarUrl: string | null;
        RupeesWon: bigint;
      }>
    >`
      SELECT u.username,
             u."displayName",
             u."avatarUrl",
             SUM(l.amount)::bigint AS "RupeesWon"
      FROM "LedgerEntry" l
      JOIN "User" u ON u.id = l."userId"
      WHERE l.type = 'WIN'
        AND l."createdAt" >= ${since}
        AND u.status = 'ACTIVE'
      GROUP BY u.id, u.username, u."displayName", u."avatarUrl"
      ORDER BY SUM(l.amount) DESC
      LIMIT ${Math.min(limit, 200)}
    `;

    return rows.map((row, index) => ({
      rank: index + 1,
      username: row.username,
      displayName: row.displayName,
      avatarUrl: row.avatarUrl,
      RupeesWon: row.RupeesWon.toString(),
    }));
  }

  /** Where one player sits, so the UI can show "you are 112th" without loading 112 rows. */
  async positionOf(userId: string, window: LeaderboardWindow, at = new Date()) {
    const since = this.since(window, at);

    const [mine] = await this.prisma.$queryRaw<Array<{ RupeesWon: bigint | null }>>`
      SELECT SUM(amount)::bigint AS "RupeesWon"
      FROM "LedgerEntry"
      WHERE "userId" = ${userId} AND type = 'WIN' AND "createdAt" >= ${since}
    `;
    const RupeesWon = mine?.RupeesWon ?? 0n;
    if (RupeesWon === 0n) return { rank: null, RupeesWon: '0' };

    const [ahead] = await this.prisma.$queryRaw<Array<{ count: bigint }>>`
      SELECT COUNT(*)::bigint AS count FROM (
        SELECT l."userId"
        FROM "LedgerEntry" l
        JOIN "User" u ON u.id = l."userId"
        WHERE l.type = 'WIN' AND l."createdAt" >= ${since} AND u.status = 'ACTIVE'
        GROUP BY l."userId"
        HAVING SUM(l.amount) > ${RupeesWon}
      ) AS better
    `;

    return { rank: Number(ahead?.count ?? 0n) + 1, RupeesWon: RupeesWon.toString() };
  }
}

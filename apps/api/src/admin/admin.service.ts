import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { DepositStatus, Prisma, UserStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { LedgerService } from '../wallet/ledger.service';
import { EconomyService } from '../common/economy.service';
import { GameConfigService } from '../games/game-config.service';
import { AuditContext, AuditService } from './audit.service';
import {
  AdjustRupeesDto,
  BlockUserDto,
  SetConfigDto,
  SetEconomyDto,
  UpdateGameDto,
} from './dto/admin.dto';

@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ledger: LedgerService,
    private readonly audit: AuditService,
    private readonly economy: EconomyService,
    private readonly gameConfig: GameConfigService,
  ) {}

  // -------------------------------------------------------------------------
  // Dashboard
  // -------------------------------------------------------------------------

  async dashboard(from: Date, to: Date) {
    const [
      totalUsers,
      newUsers,
      activeUsers,
      issued,
      wagered,
      won,
      deposited,
      depositCount,
      awaitingReview,
      openRounds,
      unresolvedChecks,
    ] = await Promise.all([
        this.prisma.user.count(),
        this.prisma.user.count({ where: { createdAt: { gte: from, lte: to } } }),
        this.prisma.ledgerEntry
          .findMany({
            where: { type: 'BET', createdAt: { gte: from, lte: to } },
            distinct: ['userId'],
            select: { userId: true },
          })
          .then((rows) => rows.length),
        this.prisma.ledgerEntry.aggregate({
          where: {
            type: { in: ['SIGNUP_BONUS', 'DAILY_BONUS', 'FAUCET', 'MISSION', 'REFERRAL'] },
            createdAt: { gte: from, lte: to },
          },
          _sum: { amount: true },
        }),
        this.prisma.ledgerEntry.aggregate({
          where: { type: 'BET', createdAt: { gte: from, lte: to } },
          _sum: { amount: true },
        }),
        this.prisma.ledgerEntry.aggregate({
          where: { type: 'WIN', createdAt: { gte: from, lte: to } },
          _sum: { amount: true },
        }),
        /**
         * Real money, which is a different question from everything above it.
         *
         * `wagered` is bet volume — the same hundred rupees staked ten times counts
         * ten times — and `issued` is bonuses, which cost nobody anything. Neither
         * answers "how much have players actually paid us", so this does: the sum of
         * the deposit claims an operator approved, inside the window.
         *
         * The amount only. Cashback is deliberately excluded: it is Rupees the house
         * gives away on top, and adding it here would inflate takings with money that
         * never arrived. Approved only, for the same reason — a declined claim is a
         * payment that was never found.
         */
        this.prisma.depositClaim.aggregate({
          where: { status: DepositStatus.APPROVED, reviewedAt: { gte: from, lte: to } },
          _sum: { amount: true },
          _count: { _all: true },
        }),
        this.prisma.depositClaim.count({
          where: { status: DepositStatus.APPROVED, reviewedAt: { gte: from, lte: to } },
        }),
        // Not windowed: a claim waiting for review is waiting now, whatever dates the
        // dashboard happens to be showing.
        this.prisma.depositClaim.aggregate({
          where: { status: DepositStatus.PENDING },
          _sum: { amount: true },
          _count: { _all: true },
        }),
        this.prisma.round.count({ where: { status: { not: 'SETTLED' } } }),
        this.prisma.ledgerCheck.count({ where: { resolvedAt: null } }),
      ]);

    const staked = -(wagered._sum.amount ?? 0n);
    const paid = won._sum.amount ?? 0n;

    return {
      window: { from: from.toISOString(), to: to.toISOString() },
      users: { total: totalUsers, new: newUsers, playedInWindow: activeUsers },
      Rupees: {
        issuedAsBonuses: (issued._sum.amount ?? 0n).toString(),
        wagered: staked.toString(),
        won: paid.toString(),
        // What the games kept. Negative means players were ahead over this window.
        houseResult: (staked - paid).toString(),
      },
      /** Money in, as opposed to Rupees moved. Price only — no cashback, no bonuses. */
      deposits: {
        total: (deposited._sum.amount ?? 0n).toString(),
        count: depositCount,
        pendingTotal: (awaitingReview._sum.amount ?? 0n).toString(),
        pendingCount: awaitingReview._count._all,
      },
      rounds: { openColourRounds: openRounds },
      // The nightly job compares every balance against the sum of its ledger entries.
      ledgerCheck: {
        unresolvedMismatches: unresolvedChecks,
        healthy: unresolvedChecks === 0,
      },
    };
  }

  /**
   * One row per day across the window: what was given away, staked, won, and how many
   * players arrived or played. Totals answer "how much"; this answers "which way is it
   * going", which is the question a dashboard is actually asked.
   *
   * Days with no activity are returned as zeroes rather than missing, so a chart shows a
   * flat stretch instead of joining across a gap that was never there.
   */
  async dailySeries(from: Date, to: Date) {
    const [ledger, players] = await Promise.all([
      this.prisma.$queryRaw<
        Array<{ day: Date; type: string; total: bigint; entries: bigint; players: bigint }>
      >(Prisma.sql`
        SELECT date_trunc('day', "createdAt") AS day,
               type::text AS type,
               SUM(amount) AS total,
               COUNT(*) AS entries,
               COUNT(DISTINCT "userId") AS players
          FROM "LedgerEntry"
         WHERE "createdAt" >= ${from} AND "createdAt" <= ${to}
         GROUP BY 1, 2
      `),
      this.prisma.$queryRaw<Array<{ day: Date; players: bigint }>>(Prisma.sql`
        SELECT date_trunc('day', "createdAt") AS day, COUNT(*) AS players
          FROM "User"
         WHERE "createdAt" >= ${from} AND "createdAt" <= ${to}
         GROUP BY 1
      `),
    ]);

    const BONUSES = new Set(['SIGNUP_BONUS', 'DAILY_BONUS', 'FAUCET', 'MISSION', 'REFERRAL']);
    const byDay = new Map<string, ReturnType<typeof emptyDay>>();

    for (let at = startOfDay(from); at <= to; at = new Date(at.getTime() + 86_400_000)) {
      byDay.set(at.toISOString().slice(0, 10), emptyDay(at));
    }

    for (const row of ledger) {
      const key = row.day.toISOString().slice(0, 10);
      const day = byDay.get(key);
      if (!day) continue;

      if (row.type === 'BET') {
        // Stakes are negative in the ledger; a chart wants them as a positive magnitude.
        day.staked = (-row.total).toString();
        day.bets = Number(row.entries);
        day.activePlayers = Number(row.players);
      } else if (row.type === 'WIN') {
        day.won = row.total.toString();
      } else if (BONUSES.has(row.type)) {
        day.bonuses = (BigInt(day.bonuses) + row.total).toString();
      }
    }

    for (const row of players) {
      const day = byDay.get(row.day.toISOString().slice(0, 10));
      if (day) day.newPlayers = Number(row.players);
    }

    return [...byDay.values()].map((day) => ({
      ...day,
      houseResult: (BigInt(day.staked) - BigInt(day.won)).toString(),
    }));
  }

  async perGameTotals(from: Date, to: Date) {
    const [colour, crash, originals] = await Promise.all([
      this.prisma.bet.aggregate({
        where: { createdAt: { gte: from, lte: to } },
        _sum: { amount: true, payout: true },
        _count: true,
      }),
      this.prisma.crashBet.aggregate({
        where: { createdAt: { gte: from, lte: to } },
        _sum: { amount: true, payout: true },
        _count: true,
      }),
      this.prisma.originalsBet.groupBy({
        by: ['game'],
        where: { createdAt: { gte: from, lte: to } },
        _sum: { amount: true, payout: true },
        _count: true,
      }),
    ]);

    const row = (game: string, count: number, staked: bigint | null, paid: bigint | null) => ({
      game,
      bets: count,
      staked: (staked ?? 0n).toString(),
      paid: (paid ?? 0n).toString(),
      houseResult: ((staked ?? 0n) - (paid ?? 0n)).toString(),
    });

    return [
      row('colour', colour._count, colour._sum.amount, colour._sum.payout),
      row('crash', crash._count, crash._sum.amount, crash._sum.payout),
      ...originals.map((entry) =>
        row(entry.game.toLowerCase(), entry._count, entry._sum.amount, entry._sum.payout),
      ),
    ];
  }

  // -------------------------------------------------------------------------
  // Users
  // -------------------------------------------------------------------------

  async searchUsers(query: string | undefined, take = 50, cursor?: string) {
    const users = await this.prisma.user.findMany({
      where: query
        ? {
            OR: [
              { username: { contains: query, mode: 'insensitive' } },
              { email: { contains: query, mode: 'insensitive' } },
              { id: query },
              { referralCode: query.toUpperCase() },
            ],
          }
        : {},
      orderBy: { createdAt: 'desc' },
      take: Math.min(take, 200),
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      select: {
        id: true,
        username: true,
        displayName: true,
        blockedUntil: true,
        email: true,
        emailVerified: true,
        status: true,
        blockedReason: true,
        balance: true,
        createdAt: true,
        lastSeenIp: true,
        referralCode: true,
        referredById: true,
        // Difficulty, so support can see at a glance which rate a player's recent bets
        // were settled at without opening each one.
        settledBets: true,
        gameMode: true,
        _count: { select: { referrals: true, originalsBets: true } },
      },
    });

    return users.map(({ _count, ...user }) => ({
      ...user,
      balance: user.balance.toString(),
      createdAt: user.createdAt.toISOString(),
      referralCount: _count.referrals,
      betCount: _count.originalsBets,
    }));
  }

  async userDetail(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { referredBy: { select: { id: true, username: true } } },
    });
    if (!user) throw new NotFoundException('That player does not exist');

    const [ledgerSum, betCount, referrals] = await Promise.all([
      this.ledger.derivedBalanceOf(userId),
      this.prisma.bet.count({ where: { userId } }),
      this.prisma.user.count({ where: { referredById: userId } }),
    ]);

    return {
      id: user.id,
      username: user.username,
      email: user.email,
      emailVerified: user.emailVerified,
      displayName: user.displayName,
      status: user.status,
      blockedReason: user.blockedReason,
      balance: user.balance.toString(),
      // Shown side by side so a mismatch is visible rather than hidden behind the cache.
      ledgerSum: ledgerSum.toString(),
      balanceMatchesLedger: user.balance === ledgerSum,
      referralCode: user.referralCode,
      referredBy: user.referredBy,
      referralCount: referrals,
      colourBets: betCount,
      lastSeenIp: user.lastSeenIp,
      deviceFingerprint: user.deviceFingerprint,
      createdAt: user.createdAt.toISOString(),
    };
  }

  async setBlocked(userId: string, dto: BlockUserDto, context: AuditContext) {
    const before = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { status: true, blockedReason: true },
    });
    if (!before) throw new NotFoundException('That player does not exist');

    const after = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.user.update({
        where: { id: userId },
        data: {
          status: dto.blocked ? UserStatus.BLOCKED : UserStatus.ACTIVE,
          blockedReason: dto.blocked ? dto.reason : null,
          blockedAt: dto.blocked ? new Date() : null,
          // A duration makes it temporary; its absence makes it permanent. Lifting a
          // block clears the date too, so an old expiry cannot linger on an open account.
          blockedUntil:
            dto.blocked && dto.hours ? new Date(Date.now() + dto.hours * 3_600_000) : null,
        },
        select: { status: true, blockedReason: true, blockedUntil: true },
      });

      // Blocking ends every open session immediately.
      if (dto.blocked) {
        await tx.refreshToken.updateMany({
          where: { userId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }

      await this.audit.record(
        {
          ...context,
          action: dto.blocked ? 'user.block' : 'user.unblock',
          entityType: 'User',
          entityId: userId,
          before,
          after: updated,
          reason: dto.reason,
        },
        tx,
      );

      return updated;
    });

    return after;
  }

  /**
   * Credits or debits a player's Rupees with a mandatory reason.
   *
   * This is the only way an admin can move Rupees, it writes a normal ADMIN_ADJUST ledger
   * entry like any other movement, and it is audited in the same transaction. There are no
   * payment or cash-value fields here because Rupees have none.
   */
  async adjustRupees(userId: string, dto: AdjustRupeesDto, context: AuditContext) {
    const delta = BigInt(dto.amount);
    if (delta === 0n) throw new BadRequestException('An adjustment of zero does nothing');

    return this.prisma.$transaction(async (tx) => {
      const before = await tx.user.findUnique({
        where: { id: userId },
        select: { balance: true },
      });
      if (!before) throw new NotFoundException('That player does not exist');

      const entry = await this.ledger.apply(tx, {
        userId,
        delta,
        type: 'ADMIN_ADJUST',
        // Unique per adjustment: a retried request creates a new one deliberately.
        idempotencyKey: `adjust:${userId}:${Date.now()}:${Math.abs(Number(delta))}`,
        ref: `admin:${context.adminId ?? 'unknown'}`,
        reason: dto.reason,
        createdById: context.adminId ?? undefined,
      });

      await this.audit.record(
        {
          ...context,
          action: 'user.Rupees.adjust',
          entityType: 'User',
          entityId: userId,
          before: { balance: before.balance.toString() },
          after: { balance: entry.balanceAfter.toString() },
          reason: dto.reason,
        },
        tx,
      );

      return {
        amount: delta.toString(),
        balance: entry.balanceAfter.toString(),
        ledgerEntryId: entry.id,
      };
    });
  }

  async userLedger(userId: string, take = 100, cursor?: string) {
    const entries = await this.ledger.history(userId, { take, cursor });
    return entries.map((entry) => ({
      id: entry.id,
      type: entry.type,
      amount: entry.amount.toString(),
      balanceAfter: entry.balanceAfter.toString(),
      ref: entry.ref,
      reason: entry.reason,
      createdAt: entry.createdAt.toISOString(),
    }));
  }

  // -------------------------------------------------------------------------
  // Games and configuration
  // -------------------------------------------------------------------------

  async games() {
    const entries = await this.prisma.gameCatalogEntry.findMany({
      orderBy: { displayOrder: 'asc' },
    });
    return entries.map((entry) => ({
      ...entry,
      minBet: entry.minBet.toString(),
      maxBet: entry.maxBet.toString(),
      updatedAt: entry.updatedAt.toISOString(),
    }));
  }

  async updateGame(slug: string, dto: UpdateGameDto, context: AuditContext) {
    const before = await this.prisma.gameCatalogEntry.findUnique({ where: { slug } });
    if (!before) throw new NotFoundException('That game does not exist');

    const after = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.gameCatalogEntry.update({
        where: { slug },
        data: {
          ...(dto.enabled !== undefined ? { enabled: dto.enabled } : {}),
          ...(dto.displayOrder !== undefined ? { displayOrder: dto.displayOrder } : {}),
          ...(dto.name ? { name: dto.name } : {}),
          ...(dto.category ? { category: dto.category } : {}),
          ...(dto.minBet ? { minBet: BigInt(dto.minBet) } : {}),
          ...(dto.maxBet ? { maxBet: BigInt(dto.maxBet) } : {}),
        },
      });

      await this.audit.record(
        {
          ...context,
          action: 'game.update',
          entityType: 'GameCatalogEntry',
          entityId: slug,
          before: { ...before, minBet: before.minBet.toString(), maxBet: before.maxBet.toString() },
          after: {
            ...updated,
            minBet: updated.minBet.toString(),
            maxBet: updated.maxBet.toString(),
          },
        },
        tx,
      );

      return updated;
    });

    this.gameConfig.invalidate();
    return { ...after, minBet: after.minBet.toString(), maxBet: after.maxBet.toString() };
  }

  /**
   * Writes a new versioned config row. Rows are never edited, so a round that has already
   * been played can always be replayed against the settings that were in force for it.
   */
  async setConfig(dto: SetConfigDto, context: AuditContext) {
    const previous = await this.prisma.gameConfig.findFirst({
      where: { game: dto.game, key: dto.key },
      orderBy: { effectiveFrom: 'desc' },
    });

    const created = await this.prisma.$transaction(async (tx) => {
      const row = await tx.gameConfig.create({
        data: {
          game: dto.game,
          key: dto.key,
          value: dto.value as Prisma.InputJsonValue,
          changedById: context.adminId,
          note: dto.note ?? null,
        },
      });

      await this.audit.record(
        {
          ...context,
          action: 'config.set',
          entityType: 'GameConfig',
          entityId: `${dto.game}:${dto.key}`,
          before: previous?.value ?? null,
          after: dto.value,
          reason: dto.note,
        },
        tx,
      );

      return row;
    });

    this.gameConfig.invalidate();
    this.economy.invalidate();
    return {
      id: created.id,
      game: created.game,
      key: created.key,
      value: created.value,
      effectiveFrom: created.effectiveFrom.toISOString(),
      note: 'Applies to rounds that open after this moment; rounds already open are unaffected.',
    };
  }

  async setEconomy(dto: SetEconomyDto, context: AuditContext) {
    return this.setConfig(
      { game: 'economy', key: dto.key, value: dto.value as never, note: dto.note },
      context,
    );
  }

  async configHistory(game: string, key: string, take = 50) {
    const rows = await this.prisma.gameConfig.findMany({
      where: { game, key },
      orderBy: { effectiveFrom: 'desc' },
      take: Math.min(take, 200),
      include: { changedBy: { select: { email: true, name: true } } },
    });

    return rows.map((row) => ({
      id: row.id,
      value: row.value,
      note: row.note,
      changedBy: row.changedBy,
      effectiveFrom: row.effectiveFrom.toISOString(),
    }));
  }

  // -------------------------------------------------------------------------
  // Rounds
  // -------------------------------------------------------------------------

  async rounds(options: { mode?: string; take?: number; cursor?: string }) {
    const rounds = await this.prisma.round.findMany({
      where: options.mode ? { mode: options.mode as never } : {},
      orderBy: { startsAt: 'desc' },
      take: Math.min(options.take ?? 50, 200),
      ...(options.cursor ? { cursor: { id: options.cursor }, skip: 1 } : {}),
    });

    return rounds.map((round) => ({
      period: round.period,
      mode: round.mode,
      status: round.status,
      seedHash: round.seedHash,
      // The seed is shown to an admin only once it is public to every player too.
      seed: round.status === 'SETTLED' ? round.seed : null,
      result: round.status === 'SETTLED' ? round.result : null,
      betCount: round.betCount,
      totalStaked: round.totalStaked.toString(),
      totalPaid: round.totalPaid.toString(),
      startsAt: round.startsAt.toISOString(),
      settledAt: round.settledAt?.toISOString() ?? null,
    }));
  }

  async crashRounds(take = 50) {
    const rounds = await this.prisma.crashRound.findMany({
      orderBy: { betsOpenAt: 'desc' },
      take: Math.min(take, 200),
    });

    return rounds.map((round) => ({
      period: round.period,
      status: round.status,
      crashPoint:
        round.status === 'SETTLED' || round.status === 'CRASHED' ? round.crashPoint : null,
      roundHash: round.status === 'SETTLED' || round.status === 'CRASHED' ? round.roundHash : null,
      betCount: round.betCount,
      totalStaked: round.totalStaked.toString(),
      totalPaid: round.totalPaid.toString(),
      betsOpenAt: round.betsOpenAt.toISOString(),
    }));
  }

  // -------------------------------------------------------------------------
  // Ledger health
  // -------------------------------------------------------------------------

  async ledgerChecks(resolved = false) {
    const rows = await this.prisma.ledgerCheck.findMany({
      where: resolved ? { resolvedAt: { not: null } } : { resolvedAt: null },
      orderBy: { createdAt: 'desc' },
      take: 200,
      include: { user: { select: { username: true } } },
    });

    return rows.map((row) => ({
      id: row.id,
      userId: row.userId,
      username: row.user.username,
      cachedBalance: row.cachedBalance.toString(),
      ledgerSum: row.ledgerSum.toString(),
      difference: (row.cachedBalance - row.ledgerSum).toString(),
      createdAt: row.createdAt.toISOString(),
      resolvedAt: row.resolvedAt?.toISOString() ?? null,
    }));
  }

  async runReconciliation(context: AuditContext) {
    const mismatches = await this.ledger.reconcile();
    await this.audit.record({
      ...context,
      action: 'ledger.reconcile',
      entityType: 'LedgerCheck',
      after: { mismatches: mismatches.length },
    });
    return { mismatches: mismatches.length, healthy: mismatches.length === 0 };
  }
}

function startOfDay(at: Date): Date {
  const day = new Date(at);
  day.setUTCHours(0, 0, 0, 0);
  return day;
}

function emptyDay(at: Date) {
  return {
    date: at.toISOString().slice(0, 10),
    staked: '0',
    won: '0',
    bonuses: '0',
    bets: 0,
    newPlayers: 0,
    activePlayers: 0,
  };
}

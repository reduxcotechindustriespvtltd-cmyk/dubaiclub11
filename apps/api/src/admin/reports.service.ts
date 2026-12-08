import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

export type ReportName =
  'users' | 'ledger' | 'colour-bets' | 'crash-bets' | 'originals-bets' | 'missions';

/**
 * CSV export for the reports screen.
 *
 * Rows are streamed out in pages rather than loaded at once, so exporting a busy month
 * does not have to fit in memory. Values are quoted and internal quotes doubled, which is
 * what keeps a username containing a comma from shifting every later column.
 */
@Injectable()
export class ReportsService {
  private static readonly PAGE = 1_000;

  constructor(private readonly prisma: PrismaService) {}

  async *csv(report: ReportName, from: Date, to: Date): AsyncGenerator<string> {
    const { header, rows } = this.definition(report, from, to);
    yield `${header.join(',')}\n`;

    let skip = 0;
    for (;;) {
      const page = await rows(skip, ReportsService.PAGE);
      if (page.length === 0) return;
      for (const row of page) yield `${row.map(escapeCsv).join(',')}\n`;
      if (page.length < ReportsService.PAGE) return;
      skip += ReportsService.PAGE;
    }
  }

  private definition(report: ReportName, from: Date, to: Date) {
    const window = { createdAt: { gte: from, lte: to } };

    switch (report) {
      case 'users':
        return {
          header: ['id', 'username', 'email', 'status', 'balance', 'referralCode', 'createdAt'],
          rows: async (skip: number, take: number) =>
            (
              await this.prisma.user.findMany({
                where: window,
                orderBy: { createdAt: 'asc' },
                skip,
                take,
              })
            ).map((user) => [
              user.id,
              user.username,
              user.email ?? '',
              user.status,
              user.balance.toString(),
              user.referralCode,
              user.createdAt.toISOString(),
            ]),
        };

      case 'ledger':
        return {
          header: ['id', 'userId', 'type', 'amount', 'balanceAfter', 'ref', 'reason', 'createdAt'],
          rows: async (skip: number, take: number) =>
            (
              await this.prisma.ledgerEntry.findMany({
                where: window,
                orderBy: { createdAt: 'asc' },
                skip,
                take,
              })
            ).map((entry) => [
              entry.id,
              entry.userId,
              entry.type,
              entry.amount.toString(),
              entry.balanceAfter.toString(),
              entry.ref ?? '',
              entry.reason ?? '',
              entry.createdAt.toISOString(),
            ]),
        };

      case 'colour-bets':
        return {
          header: ['id', 'userId', 'period', 'pick', 'amount', 'payout', 'status', 'createdAt'],
          rows: async (skip: number, take: number) =>
            (
              await this.prisma.bet.findMany({
                where: window,
                orderBy: { createdAt: 'asc' },
                skip,
                take,
                include: { round: { select: { period: true } } },
              })
            ).map((bet) => [
              bet.id,
              bet.userId,
              bet.round.period,
              bet.pick,
              bet.amount.toString(),
              bet.payout.toString(),
              bet.status,
              bet.createdAt.toISOString(),
            ]),
        };

      case 'crash-bets':
        return {
          header: [
            'id',
            'userId',
            'period',
            'amount',
            'autoCashOut',
            'cashedOutAt',
            'payout',
            'status',
            'createdAt',
          ],
          rows: async (skip: number, take: number) =>
            (
              await this.prisma.crashBet.findMany({
                where: window,
                orderBy: { createdAt: 'asc' },
                skip,
                take,
                include: { round: { select: { period: true } } },
              })
            ).map((bet) => [
              bet.id,
              bet.userId,
              bet.round.period,
              bet.amount.toString(),
              bet.autoCashOut?.toString() ?? '',
              bet.cashedOutAt?.toString() ?? '',
              bet.payout.toString(),
              bet.status,
              bet.createdAt.toISOString(),
            ]),
        };

      case 'originals-bets':
        return {
          header: [
            'id',
            'userId',
            'game',
            'amount',
            'multiplier',
            'payout',
            'serverSeedHash',
            'clientSeed',
            'nonce',
            'createdAt',
          ],
          rows: async (skip: number, take: number) =>
            (
              await this.prisma.originalsBet.findMany({
                where: window,
                orderBy: { createdAt: 'asc' },
                skip,
                take,
              })
            ).map((bet) => [
              bet.id,
              bet.userId,
              bet.game,
              bet.amount.toString(),
              bet.multiplier.toString(),
              bet.payout.toString(),
              bet.serverSeedHash,
              bet.clientSeed,
              bet.nonce.toString(),
              bet.createdAt.toISOString(),
            ]),
        };

      case 'missions':
      default:
        return {
          header: ['userId', 'mission', 'periodKey', 'progress', 'completedAt', 'claimedAt'],
          rows: async (skip: number, take: number) =>
            (
              await this.prisma.userMission.findMany({
                where: { claimedAt: { gte: from, lte: to } },
                orderBy: { claimedAt: 'asc' },
                skip,
                take,
                include: { mission: { select: { slug: true } } },
              })
            ).map((row) => [
              row.userId,
              row.mission.slug,
              row.periodKey,
              row.progress.toString(),
              row.completedAt?.toISOString() ?? '',
              row.claimedAt?.toISOString() ?? '',
            ]),
        };
    }
  }
}

function escapeCsv(value: string): string {
  return `"${value.replace(/"/g, '""')}"`;
}

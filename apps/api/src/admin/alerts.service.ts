import { Injectable } from '@nestjs/common';
import { DepositStatus, UserStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

/** How serious a signal is, which is only ever a hint about what to look at first. */
export type AlertLevel = 'high' | 'medium' | 'low';

export interface Alert {
  /** Stable across refreshes, so a screen can key rows without them jumping. */
  id: string;
  kind: string;
  level: AlertLevel;
  userId: string;
  username: string;
  balance: string;
  status: UserStatus;
  blockedUntil: string | null;
  /** One line a person can act on, with the actual figures in it. */
  summary: string;
  /** When the behaviour happened, not when this was computed. */
  at: string;
  count: number;
}

/** Accounts sharing an address or device below this many are ordinary. */
const SHARED_ACCOUNT_THRESHOLD = 3;
/** Declined deposit claims before it is worth a look. */
const DECLINED_DEPOSIT_THRESHOLD = 2;
/** Bets inside the window below that suggest a script rather than a person. */
const RAPID_BET_THRESHOLD = 60;
const RAPID_BET_WINDOW_MINUTES = 5;

/**
 * Signals worth a person's attention.
 *
 * Computed from the records that already exist rather than stored, so there is no second
 * copy of the truth to drift and nothing to backfill. Every alert names the figures it
 * was raised on, because an operator about to block somebody's account should be able to
 * see what the claim rests on rather than trusting a label.
 *
 * Nothing here blocks anybody or acts on its own. These are leads, and some will be
 * innocent — a shared address is a household or an office as often as it is one person
 * with five accounts. The decision stays with the operator, and the block they make is
 * audited to them.
 */
@Injectable()
export class AlertsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(): Promise<Alert[]> {
    const [shared, declined, rapid] = await Promise.all([
      this.sharedAccounts(),
      this.repeatedDeclinedDeposits(),
      this.rapidBetting(),
    ]);

    const order: Record<AlertLevel, number> = { high: 0, medium: 1, low: 2 };
    return [...shared, ...declined, ...rapid].sort(
      (a, b) => order[a.level] - order[b.level] || b.at.localeCompare(a.at),
    );
  }

  /**
   * Several accounts reaching the site from one address or one device.
   *
   * The commonest shape of bonus abuse: one person, many accounts, each collecting the
   * signup bonus and the referral reward for the others. Deliberately not conclusive —
   * a family, a hostel or an office share an address honestly — so it is raised as
   * something to look at rather than something that happened.
   */
  private async sharedAccounts(): Promise<Alert[]> {
    const [byIp, byDevice] = await Promise.all([
      this.prisma.user.groupBy({
        by: ['lastSeenIp'],
        where: { lastSeenIp: { not: null } },
        _count: { _all: true },
        having: { lastSeenIp: { _count: { gte: SHARED_ACCOUNT_THRESHOLD } } },
      }),
      this.prisma.user.groupBy({
        by: ['deviceFingerprint'],
        where: { deviceFingerprint: { not: null } },
        _count: { _all: true },
        having: { deviceFingerprint: { _count: { gte: SHARED_ACCOUNT_THRESHOLD } } },
      }),
    ]);

    const alerts: Alert[] = [];

    for (const group of byIp) {
      const members = await this.prisma.user.findMany({
        where: { lastSeenIp: group.lastSeenIp },
        select: USER_FIELDS,
        orderBy: { createdAt: 'desc' },
        take: 20,
      });
      for (const user of members) {
        alerts.push({
          ...base(user, 'shared-ip', group._count._all >= 5 ? 'high' : 'medium'),
          id: `ip:${group.lastSeenIp}:${user.id}`,
          summary: `${group._count._all} accounts share the address ${group.lastSeenIp}`,
          count: group._count._all,
        });
      }
    }

    for (const group of byDevice) {
      const members = await this.prisma.user.findMany({
        where: { deviceFingerprint: group.deviceFingerprint },
        select: USER_FIELDS,
        orderBy: { createdAt: 'desc' },
        take: 20,
      });
      for (const user of members) {
        alerts.push({
          // A shared device is a stronger signal than a shared address: an address can
          // be a building, a device is a handset.
          ...base(user, 'shared-device', 'high'),
          id: `device:${group.deviceFingerprint}:${user.id}`,
          summary: `${group._count._all} accounts share one device`,
          count: group._count._all,
        });
      }
    }

    return alerts;
  }

  /** Repeatedly claiming payments that turn out not to have arrived. */
  private async repeatedDeclinedDeposits(): Promise<Alert[]> {
    const groups = await this.prisma.depositClaim.groupBy({
      by: ['userId'],
      where: { status: DepositStatus.DECLINED },
      _count: { _all: true },
      _max: { reviewedAt: true },
      having: { userId: { _count: { gte: DECLINED_DEPOSIT_THRESHOLD } } },
    });
    if (groups.length === 0) return [];

    const users = await this.prisma.user.findMany({
      where: { id: { in: groups.map((group) => group.userId) } },
      select: USER_FIELDS,
    });
    const byId = new Map(users.map((user) => [user.id, user]));

    return groups.flatMap((group) => {
      const user = byId.get(group.userId);
      if (!user) return [];
      return [
        {
          ...base(user, 'declined-deposits', group._count._all >= 4 ? 'high' : 'medium'),
          id: `declined:${group.userId}`,
          summary: `${group._count._all} deposit claims declined`,
          at: group._max.reviewedAt?.toISOString() ?? new Date().toISOString(),
          count: group._count._all,
        },
      ];
    });
  }

  /** More bets in a few minutes than a person places by hand. */
  private async rapidBetting(): Promise<Alert[]> {
    const since = new Date(Date.now() - RAPID_BET_WINDOW_MINUTES * 60_000);
    const groups = await this.prisma.originalsBet.groupBy({
      by: ['userId'],
      where: { createdAt: { gte: since } },
      _count: { _all: true },
      _max: { createdAt: true },
      having: { userId: { _count: { gte: RAPID_BET_THRESHOLD } } },
    });
    if (groups.length === 0) return [];

    const users = await this.prisma.user.findMany({
      where: { id: { in: groups.map((group) => group.userId) } },
      select: USER_FIELDS,
    });
    const byId = new Map(users.map((user) => [user.id, user]));

    return groups.flatMap((group) => {
      const user = byId.get(group.userId);
      if (!user) return [];
      return [
        {
          ...base(user, 'rapid-betting', 'medium'),
          id: `rapid:${group.userId}`,
          summary: `${group._count._all} bets in ${RAPID_BET_WINDOW_MINUTES} minutes`,
          at: group._max.createdAt?.toISOString() ?? new Date().toISOString(),
          count: group._count._all,
        },
      ];
    });
  }
}

const USER_FIELDS = {
  id: true,
  username: true,
  balance: true,
  status: true,
  blockedUntil: true,
  createdAt: true,
} as const;

type UserRow = {
  id: string;
  username: string;
  balance: bigint;
  status: UserStatus;
  blockedUntil: Date | null;
  createdAt: Date;
};

function base(user: UserRow, kind: string, level: AlertLevel) {
  return {
    kind,
    level,
    userId: user.id,
    username: user.username,
    balance: user.balance.toString(),
    status: user.status,
    blockedUntil: user.blockedUntil?.toISOString() ?? null,
    at: user.createdAt.toISOString(),
    id: '',
    summary: '',
    count: 0,
  };
}

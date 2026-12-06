import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Mission, MissionCadence } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { LedgerService } from '../wallet/ledger.service';

export type MissionEvent = 'BET' | 'DISTINCT_GAMES' | 'WIN_AMOUNT' | 'ROTATE_SEEDS';

interface MissionRule {
  event: MissionEvent;
  target: number;
  game?: string;
}

export interface MissionView {
  id: string;
  slug: string;
  title: string;
  description: string;
  cadence: MissionCadence;
  rewardRupees: string;
  target: number;
  progress: number;
  complete: boolean;
  claimed: boolean;
  periodKey: string;
}

/**
 * Missions pay Rupees for playing. Nothing here can pay anything else.
 *
 * Progress is **derived** from what the player actually did — bets placed, games tried,
 * Rupees won — rather than maintained as a counter that game code has to remember to
 * increment. A derived number cannot drift out of step with reality, and a mission added
 * later immediately reflects play that already happened.
 */
@Injectable()
export class MissionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ledger: LedgerService,
  ) {}

  /** UTC day, ISO week, or a single bucket for one-off missions. */
  periodKey(cadence: MissionCadence, at = new Date()): string {
    if (cadence === MissionCadence.ONE_OFF) return 'all';
    if (cadence === MissionCadence.DAILY) return at.toISOString().slice(0, 10).replace(/-/g, '');

    // ISO week: Thursday of the current week decides the year.
    const date = new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth(), at.getUTCDate()));
    const dayNumber = (date.getUTCDay() + 6) % 7;
    date.setUTCDate(date.getUTCDate() - dayNumber + 3);
    const firstThursday = new Date(Date.UTC(date.getUTCFullYear(), 0, 4));
    const week =
      1 +
      Math.round(
        (date.getTime() - firstThursday.getTime()) / 604_800_000 -
          ((firstThursday.getUTCDay() + 6) % 7) / 7,
      );
    return `${date.getUTCFullYear()}W${String(week).padStart(2, '0')}`;
  }

  periodStart(cadence: MissionCadence, at = new Date()): Date {
    if (cadence === MissionCadence.ONE_OFF) return new Date(0);
    if (cadence === MissionCadence.DAILY) {
      return new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth(), at.getUTCDate()));
    }
    const dayNumber = (at.getUTCDay() + 6) % 7;
    const monday = new Date(
      Date.UTC(at.getUTCFullYear(), at.getUTCMonth(), at.getUTCDate() - dayNumber),
    );
    return monday;
  }

  async list(userId: string, at = new Date()): Promise<MissionView[]> {
    const missions = await this.prisma.mission.findMany({
      where: { enabled: true },
      orderBy: { displayOrder: 'asc' },
    });

    const views: MissionView[] = [];
    for (const mission of missions) {
      views.push(await this.view(userId, mission, at));
    }
    return views;
  }

  private async view(userId: string, mission: Mission, at: Date): Promise<MissionView> {
    const rule = mission.rule as unknown as MissionRule;
    const periodKey = this.periodKey(mission.cadence, at);
    const progress = await this.progressOf(userId, rule, mission.cadence, at);

    const record = await this.prisma.userMission.findUnique({
      where: { userId_missionId_periodKey: { userId, missionId: mission.id, periodKey } },
    });

    return {
      id: mission.id,
      slug: mission.slug,
      title: mission.title,
      description: mission.description,
      cadence: mission.cadence,
      rewardRupees: mission.rewardRupees.toString(),
      target: rule.target,
      progress: Math.min(progress, rule.target),
      complete: progress >= rule.target,
      claimed: record?.claimedAt != null,
      periodKey,
    };
  }

  /** Counts what the player actually did in this mission's window. */
  private async progressOf(
    userId: string,
    rule: MissionRule,
    cadence: MissionCadence,
    at: Date,
  ): Promise<number> {
    const since = this.periodStart(cadence, at);

    switch (rule.event) {
      case 'BET': {
        const [colour, crash, originals] = await Promise.all([
          this.prisma.bet.count({ where: { userId, createdAt: { gte: since } } }),
          this.prisma.crashBet.count({ where: { userId, createdAt: { gte: since } } }),
          this.prisma.originalsBet.count({ where: { userId, createdAt: { gte: since } } }),
        ]);
        return colour + crash + originals;
      }

      case 'DISTINCT_GAMES': {
        const [colour, crash, originals] = await Promise.all([
          this.prisma.bet.count({ where: { userId, createdAt: { gte: since } } }),
          this.prisma.crashBet.count({ where: { userId, createdAt: { gte: since } } }),
          this.prisma.originalsBet.findMany({
            where: { userId, createdAt: { gte: since } },
            distinct: ['game'],
            select: { game: true },
          }),
        ]);
        return (colour > 0 ? 1 : 0) + (crash > 0 ? 1 : 0) + originals.length;
      }

      case 'WIN_AMOUNT': {
        const won = await this.prisma.ledgerEntry.aggregate({
          where: { userId, type: 'WIN', createdAt: { gte: since } },
          _sum: { amount: true },
        });
        return Number(won._sum.amount ?? 0n);
      }

      case 'ROTATE_SEEDS':
        return this.prisma.seedPair.count({
          where: { userId, revealedAt: { gte: since } },
        });

      default:
        return 0;
    }
  }

  /**
   * Pays a completed mission. The idempotency key contains the mission and its period, so
   * two taps, a retry, or two servers racing all result in exactly one payment.
   */
  async claim(userId: string, slug: string, at = new Date()) {
    const mission = await this.prisma.mission.findUnique({ where: { slug } });
    if (!mission || !mission.enabled) throw new NotFoundException('That mission does not exist');

    const view = await this.view(userId, mission, at);
    if (!view.complete) throw new BadRequestException('That mission is not complete yet');
    if (view.claimed) throw new BadRequestException('You have already claimed that reward');

    return this.prisma.$transaction(async (tx) => {
      await tx.userMission.upsert({
        where: {
          userId_missionId_periodKey: {
            userId,
            missionId: mission.id,
            periodKey: view.periodKey,
          },
        },
        update: { progress: view.progress, completedAt: new Date(), claimedAt: new Date() },
        create: {
          userId,
          missionId: mission.id,
          periodKey: view.periodKey,
          progress: view.progress,
          completedAt: new Date(),
          claimedAt: new Date(),
        },
      });

      const entry = await this.ledger.apply(tx, {
        userId,
        delta: mission.rewardRupees,
        type: 'MISSION',
        idempotencyKey: `mission:${userId}:${mission.id}:${view.periodKey}`,
        ref: `mission:${mission.slug}`,
      });

      return { reward: mission.rewardRupees.toString(), balance: entry.balanceAfter.toString() };
    });
  }
}

import { BadRequestException, Injectable } from '@nestjs/common';
import { LedgerType, WheelSpinSource } from '@prisma/client';
import {
  DEFAULT_WHEEL,
  wheelExpectedRupees,
  wheelPrize,
  type WheelSegment,
} from '@gamezone/game-math';
import { PrismaService } from '../prisma/prisma.service';
import { LedgerService } from '../wallet/ledger.service';
import { SeedPairService } from '../games/originals/seed-pair.service';
import { GameConfigService } from '../games/game-config.service';

/** Spins a player is given for each friend who signs up with their code. */
const SPINS_PER_REFERRAL = 1;

/** The free spin everybody gets, and how long until the next one. */
const DAILY_SPINS = 1;
const DAILY_RESET_MS = 24 * 60 * 60 * 1000;

/**
 * The invite wheel.
 *
 * Spins are earned by inviting people, never bought — there is nothing to stake and
 * nothing to buy a spin with. The segment is decided by the published algorithm from the
 * player's own seed pair, exactly as the single-player games are, so a spin can be
 * recomputed once the server seed is revealed.
 *
 * There are two ways to hold a spin, and they are counted apart:
 *
 *   - one for every friend who signs up with your code, which never expires;
 *   - one free every twenty-four hours, which does.
 *
 * Both are derived from rows that already exist — referrals on one side, the spins
 * already taken on the other — rather than from a counter code has to remember to
 * increment, which is the same reasoning the missions use. Telling the two apart is why
 * a spin records its source: without it a free daily spin would silently eat a referral
 * spin somebody had earned.
 */
@Injectable()
export class WheelService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ledger: LedgerService,
    private readonly seeds: SeedPairService,
    private readonly config: GameConfigService,
  ) {}

  /** The wheel as configured. Global: there is no per-player variant of this call. */
  async segments(): Promise<WheelSegment[]> {
    return this.config.wheelSegments();
  }

  /**
   * What this player holds right now, counted from the record rather than remembered.
   *
   * `now` is passed in so the two callers below read the same instant: deciding a daily
   * spin is available and then writing it under a clock that has since ticked past the
   * boundary is the one race this needs to be free of.
   */
  private async entitlement(userId: string, now: Date) {
    const [referrals, referralSpins, lastDaily] = await Promise.all([
      this.prisma.user.count({ where: { referredById: userId } }),
      this.prisma.wheelSpin.count({ where: { userId, source: WheelSpinSource.REFERRAL } }),
      this.prisma.wheelSpin.findFirst({
        where: { userId, source: WheelSpinSource.DAILY },
        orderBy: { createdAt: 'desc' },
        select: { createdAt: true },
      }),
    ]);

    const fromReferrals = Math.max(0, referrals * SPINS_PER_REFERRAL - referralSpins);
    const dailyReadyAt = lastDaily
      ? new Date(lastDaily.createdAt.getTime() + DAILY_RESET_MS)
      : null;
    const dailyReady = dailyReadyAt === null || dailyReadyAt <= now;

    return {
      referrals,
      referralSpins,
      fromReferrals,
      fromDaily: dailyReady ? DAILY_SPINS : 0,
      // Null once it is ready: a screen should show the spin, not a countdown to it.
      dailyReadyAt: dailyReady ? null : dailyReadyAt,
      available: fromReferrals + (dailyReady ? DAILY_SPINS : 0),
    };
  }

  async state(userId: string) {
    const now = new Date();
    const [segments, held, taken, seedPair, recent] = await Promise.all([
      this.segments(),
      this.entitlement(userId, now),
      this.prisma.wheelSpin.count({ where: { userId } }),
      this.seeds.active(userId),
      this.prisma.wheelSpin.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: 20,
      }),
    ]);

    return {
      segments: segments.map((segment) => ({
        Rupees: segment.Rupees,
        label: segment.label ?? String(segment.Rupees),
      })),
      spinsAvailable: held.available,
      spinsEarned: held.referrals * SPINS_PER_REFERRAL,
      spinsTaken: taken,
      spinsPerReferral: SPINS_PER_REFERRAL,
      /** The free spin, and when the next one unlocks. Null while one is waiting. */
      dailySpin: {
        available: held.fromDaily > 0,
        readyAt: held.dailyReadyAt?.toISOString() ?? null,
        resetHours: DAILY_RESET_MS / 3_600_000,
      },
      spinsFromReferrals: held.fromReferrals,
      averagePrize: Math.round(wheelExpectedRupees(segments)),
      fairness: {
        serverSeedHash: seedPair.serverSeedHash,
        clientSeed: seedPair.clientSeed,
        nextNonce: seedPair.nonce + 1,
      },
      history: recent.map((spin) => ({
        id: spin.id,
        segmentIndex: spin.segmentIndex,
        Rupees: spin.Rupees.toString(),
        at: spin.createdAt.toISOString(),
      })),
    };
  }

  /**
   * Takes one spin.
   *
   * The free daily one goes first when it is there: it is the perishable entitlement,
   * and spending a referral spin while a free one sits unused would cost the player
   * something for nothing. The prize is paid through the same ledger as everything else,
   * under the type that says where it actually came from, and is idempotent on the
   * spin's own id.
   */
  async spin(userId: string) {
    const now = new Date();
    const [segments, held] = await Promise.all([this.segments(), this.entitlement(userId, now)]);

    if (held.available <= 0) {
      const wait = held.dailyReadyAt
        ? ` Your next free spin unlocks ${describeWait(held.dailyReadyAt, now)}.`
        : '';
      throw new BadRequestException(
        `No spins left. Invite a friend and you get another one when they join.${wait}`,
      );
    }

    const source = held.fromDaily > 0 ? WheelSpinSource.DAILY : WheelSpinSource.REFERRAL;

    const pair = await this.seeds.active(userId);
    const nonce = pair.nonce + 1;
    const { index, Rupees } = wheelPrize(
      { serverSeed: pair.serverSeed, clientSeed: pair.clientSeed, nonce },
      segments,
    );

    const spin = await this.prisma.$transaction(async (tx) => {
      await tx.seedPair.update({ where: { id: pair.id }, data: { nonce } });

      const created = await tx.wheelSpin.create({
        data: {
          userId,
          seedPairId: pair.id,
          nonce,
          segmentIndex: index,
          Rupees,
          source,
          serverSeedHash: pair.serverSeedHash,
          clientSeed: pair.clientSeed,
        },
      });

      if (Rupees > 0n) {
        await this.ledger.apply(tx, {
          userId,
          delta: Rupees,
          // A free spin is not a referral reward, and the wallet history should not
          // call it one.
          type: source === WheelSpinSource.DAILY ? LedgerType.DAILY_BONUS : LedgerType.REFERRAL,
          idempotencyKey: `wheel:${created.id}`,
          ref: `wheel:${created.id}`,
        });
      }

      return created;
    });

    return {
      spinId: spin.id,
      segmentIndex: index,
      Rupees: Rupees.toString(),
      balance: (await this.ledger.balanceOf(userId)).toString(),
      fairness: {
        serverSeedHash: pair.serverSeedHash,
        clientSeed: pair.clientSeed,
        nonce,
      },
      source,
      spinsAvailable: held.available - 1,
    };
  }
}

/** "in about 7 hours", for a message that has to say when without naming a timestamp. */
function describeWait(readyAt: Date, now: Date): string {
  const minutes = Math.max(1, Math.round((readyAt.getTime() - now.getTime()) / 60_000));
  if (minutes < 60) return `in ${minutes} minute${minutes === 1 ? '' : 's'}`;
  const hours = Math.round(minutes / 60);
  return `in about ${hours} hour${hours === 1 ? '' : 's'}`;
}

export { DEFAULT_WHEEL };

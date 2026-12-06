import { BadRequestException, Injectable } from '@nestjs/common';
import { LedgerType } from '@prisma/client';
import { DEFAULT_WHEEL, wheelExpectedRupees, wheelPrize, type WheelSegment } from '@gamezone/game-math';
import { PrismaService } from '../prisma/prisma.service';
import { LedgerService } from '../wallet/ledger.service';
import { SeedPairService } from '../games/originals/seed-pair.service';
import { GameConfigService } from '../games/game-config.service';

/** Spins a player is given for each friend who signs up with their code. */
const SPINS_PER_REFERRAL = 1;

/**
 * The invite wheel.
 *
 * Spins are earned by inviting people, never bought — there is nothing to stake and
 * nothing to buy a spin with. The segment is decided by the published algorithm from the
 * player's own seed pair, exactly as the single-player games are, so a spin can be
 * recomputed once the server seed is revealed.
 *
 * How many spins somebody has is derived from how many friends they brought and how many
 * spins they have taken — not a counter that code has to remember to increment, which is
 * the same reasoning the missions use.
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

  async state(userId: string) {
    const [segments, earned, taken, seedPair, recent] = await Promise.all([
      this.segments(),
      this.prisma.user.count({ where: { referredById: userId } }),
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
      spinsAvailable: Math.max(0, earned * SPINS_PER_REFERRAL - taken),
      spinsEarned: earned * SPINS_PER_REFERRAL,
      spinsTaken: taken,
      spinsPerReferral: SPINS_PER_REFERRAL,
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
   * Takes one spin. The prize is credited as a referral reward, which is what it is:
   * Rupees earned by bringing somebody in, paid through the same ledger as everything
   * else and idempotent on the spin's own id.
   */
  async spin(userId: string) {
    const segments = await this.segments();

    const [earned, taken] = await Promise.all([
      this.prisma.user.count({ where: { referredById: userId } }),
      this.prisma.wheelSpin.count({ where: { userId } }),
    ]);
    if (earned * SPINS_PER_REFERRAL - taken <= 0) {
      throw new BadRequestException(
        'No spins left. Invite a friend and you get another one when they join.',
      );
    }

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
          serverSeedHash: pair.serverSeedHash,
          clientSeed: pair.clientSeed,
        },
      });

      if (Rupees > 0n) {
        await this.ledger.apply(tx, {
          userId,
          delta: Rupees,
          type: LedgerType.REFERRAL,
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
      spinsAvailable: earned * SPINS_PER_REFERRAL - taken - 1,
    };
  }
}

export { DEFAULT_WHEEL };

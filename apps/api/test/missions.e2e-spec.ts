import { PrismaClient } from '@prisma/client';
import { MissionsService } from '../src/missions/missions.service';
import { ReferralsService } from '../src/missions/referrals.service';
import { LeaderboardService } from '../src/leaderboard/leaderboard.service';
import { OriginalsService } from '../src/games/originals/originals.service';
import { SeedPairService } from '../src/games/originals/seed-pair.service';
import { GameConfigService } from '../src/games/game-config.service';
import { LedgerService } from '../src/wallet/ledger.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { ConfigService } from '@nestjs/config';
import { GameModeService } from '../src/games/game-mode.service';
import { loadGameModeConfig } from '../src/config/game-mode.config';
import { cachedBalance, createPlayer, passthroughCache, testPrisma } from './helpers/db';

/**
 * A mode service with difficulty switched off, for the suites that predate it.
 *
 * Off means every bet settles in NORMAL at the game's published return, which is exactly
 * what these tests were written against — so they keep measuring the thing they were
 * written to measure rather than quietly testing hard mode by accident.
 */
function normalModeOnly(prisma: PrismaService): GameModeService {
  const settings = loadGameModeConfig();
  const config = {
    getOrThrow: () => ({ ...settings, enabled: false }),
  } as unknown as ConfigService;
  return new GameModeService(prisma, config);
}

describe('missions, referrals and leaderboards', () => {
  let prisma: PrismaClient;
  let missions: MissionsService;
  let referrals: ReferralsService;
  let leaderboard: LeaderboardService;
  let originals: OriginalsService;
  let seeds: SeedPairService;

  async function mission(slug: string, rule: object, reward: bigint, cadence: 'DAILY' | 'WEEKLY' | 'ONE_OFF') {
    return prisma.mission.upsert({
      where: { slug },
      update: { rule, rewardRupees: reward, cadence, enabled: true },
      create: {
        slug,
        title: slug,
        description: slug,
        cadence,
        rule,
        rewardRupees: reward,
      },
    });
  }

  beforeAll(async () => {
    prisma = testPrisma();
    await prisma.$connect();
    await prisma.userMission.deleteMany();
    await prisma.mission.deleteMany();

    const service = prisma as unknown as PrismaService;
    const ledger = new LedgerService(service);
    seeds = new SeedPairService(service);
    missions = new MissionsService(service, ledger);
    referrals = new ReferralsService(service);
    leaderboard = new LeaderboardService(service, passthroughCache());
    originals = new OriginalsService(
      service,
      ledger,
      new GameConfigService(service),
      seeds,
      passthroughCache(),
      normalModeOnly(service),
    );

    await mission('test-play-3', { event: 'BET', target: 3 }, 100n, 'DAILY');
    await mission('test-rotate', { event: 'ROTATE_SEEDS', target: 1 }, 250n, 'ONE_OFF');
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  describe('period keys', () => {
    it('buckets daily missions by UTC day', () => {
      expect(missions.periodKey('DAILY', new Date('2026-11-16T23:59:59Z'))).toBe('20261116');
      expect(missions.periodKey('DAILY', new Date('2026-11-17T00:00:00Z'))).toBe('20261117');
    });

    it('buckets weekly missions by ISO week', () => {
      // Monday 16 Nov 2026 and the Sunday that closes the same week.
      expect(missions.periodKey('WEEKLY', new Date('2026-11-16T00:00:00Z'))).toBe(
        missions.periodKey('WEEKLY', new Date('2026-11-22T23:59:59Z')),
      );
      expect(missions.periodKey('WEEKLY', new Date('2026-11-23T00:00:00Z'))).not.toBe(
        missions.periodKey('WEEKLY', new Date('2026-11-22T23:59:59Z')),
      );
    });

    it('uses a single bucket for one-off missions', () => {
      expect(missions.periodKey('ONE_OFF')).toBe('all');
    });
  });

  describe('progress is derived from play', () => {
    it('counts bets the player actually placed', async () => {
      const player = await createPlayer(prisma, 10_000n);

      const before = await missions.list(player.id);
      expect(before.find((m) => m.slug === 'test-play-3')?.progress).toBe(0);

      for (let i = 0; i < 3; i += 1) await originals.dice(player.id, 10n, 50, 'UNDER');

      const after = await missions.list(player.id);
      const view = after.find((m) => m.slug === 'test-play-3');
      expect(view?.progress).toBe(3);
      expect(view?.complete).toBe(true);
    });

    it('reflects play that happened before a mission existed', async () => {
      const player = await createPlayer(prisma, 10_000n);
      for (let i = 0; i < 4; i += 1) await originals.dice(player.id, 10n, 50, 'UNDER');

      // A counter-based design would start this mission at zero; a derived one does not.
      await mission('test-added-later', { event: 'BET', target: 4 }, 50n, 'DAILY');

      const views = await missions.list(player.id);
      expect(views.find((m) => m.slug === 'test-added-later')?.complete).toBe(true);
    });

    it('counts seed rotations', async () => {
      const player = await createPlayer(prisma, 1_000n);
      expect((await missions.list(player.id)).find((m) => m.slug === 'test-rotate')?.progress).toBe(0);

      await seeds.rotate(player.id);
      expect((await missions.list(player.id)).find((m) => m.slug === 'test-rotate')?.complete).toBe(
        true,
      );
    });
  });

  describe('claiming', () => {
    it('pays a completed mission once', async () => {
      const player = await createPlayer(prisma, 10_000n);
      for (let i = 0; i < 3; i += 1) await originals.dice(player.id, 10n, 50, 'UNDER');

      const before = await cachedBalance(prisma, player.id);
      await missions.claim(player.id, 'test-play-3');
      expect(await cachedBalance(prisma, player.id)).toBe(before + 100n);
    });

    it('refuses a second claim in the same period', async () => {
      const player = await createPlayer(prisma, 10_000n);
      for (let i = 0; i < 3; i += 1) await originals.dice(player.id, 10n, 50, 'UNDER');

      await missions.claim(player.id, 'test-play-3');
      await expect(missions.claim(player.id, 'test-play-3')).rejects.toThrow(/already claimed/);
      expect(
        await prisma.ledgerEntry.count({ where: { userId: player.id, type: 'MISSION' } }),
      ).toBe(1);
    });

    it('refuses a mission that is not complete', async () => {
      const player = await createPlayer(prisma, 10_000n);
      await originals.dice(player.id, 10n, 50, 'UNDER');
      await expect(missions.claim(player.id, 'test-play-3')).rejects.toThrow(/not complete/);
    });

    it('refuses an unknown mission', async () => {
      const player = await createPlayer(prisma, 1_000n);
      await expect(missions.claim(player.id, 'no-such-mission')).rejects.toThrow(/does not exist/);
    });
  });

  describe('referrals', () => {
    it('reports the code, who joined and what it paid', async () => {
      const referrer = await createPlayer(prisma, 0n);
      const invited = await createPlayer(prisma, 0n);

      await prisma.user.update({
        where: { id: invited.id },
        data: { referredById: referrer.id },
      });
      await prisma.ledgerEntry.create({
        data: {
          userId: referrer.id,
          type: 'REFERRAL',
          amount: 500n,
          balanceAfter: 500n,
          idempotencyKey: `referrer:${invited.id}`,
        },
      });

      const summary = await referrals.summary(referrer.id);
      expect(summary.totalReferred).toBe(1);
      expect(summary.RupeesEarned).toBe('500');
      expect(summary.referrals[0]?.username).toBe(invited.username);
    });
  });

  describe('leaderboards', () => {
    it('ranks by Rupees won and ignores bonuses', async () => {
      await prisma.ledgerEntry.deleteMany({ where: { type: 'WIN' } });

      const big = await createPlayer(prisma, 0n);
      const small = await createPlayer(prisma, 0n);
      const bonusOnly = await createPlayer(prisma, 0n);

      const win = (userId: string, amount: bigint, key: string) =>
        prisma.ledgerEntry.create({
          data: { userId, type: 'WIN', amount, balanceAfter: amount, idempotencyKey: key },
        });

      await win(big.id, 5_000n, `lb-big-${big.id}`);
      await win(small.id, 1_000n, `lb-small-${small.id}`);
      await prisma.ledgerEntry.create({
        data: {
          userId: bonusOnly.id,
          type: 'DAILY_BONUS',
          amount: 9_999n,
          balanceAfter: 9_999n,
          idempotencyKey: `lb-bonus-${bonusOnly.id}`,
        },
      });

      const top = await leaderboard.top('daily', 10);
      expect(top[0]?.username).toBe(big.username);
      expect(top[0]?.RupeesWon).toBe('5000');
      expect(top[1]?.username).toBe(small.username);
      expect(top.map((row) => row.username)).not.toContain(bonusOnly.username);
    });

    it('excludes blocked accounts', async () => {
      const blocked = await createPlayer(prisma, 0n);
      await prisma.ledgerEntry.create({
        data: {
          userId: blocked.id,
          type: 'WIN',
          amount: 100_000n,
          balanceAfter: 100_000n,
          idempotencyKey: `lb-blocked-${blocked.id}`,
        },
      });
      await prisma.user.update({ where: { id: blocked.id }, data: { status: 'BLOCKED' } });

      const top = await leaderboard.top('daily', 10);
      expect(top.map((row) => row.username)).not.toContain(blocked.username);
    });

    it('reports a player position without loading the whole board', async () => {
      const player = await createPlayer(prisma, 0n);
      expect(await leaderboard.positionOf(player.id, 'daily')).toEqual({
        rank: null,
        RupeesWon: '0',
      });

      await prisma.ledgerEntry.create({
        data: {
          userId: player.id,
          type: 'WIN',
          amount: 2_000n,
          balanceAfter: 2_000n,
          idempotencyKey: `lb-pos-${player.id}`,
        },
      });

      const position = await leaderboard.positionOf(player.id, 'daily');
      expect(position.RupeesWon).toBe('2000');
      expect(position.rank).toBeGreaterThan(0);
    });
  });
});

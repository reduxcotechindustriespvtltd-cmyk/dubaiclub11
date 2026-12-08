import { PrismaClient } from '@prisma/client';
import {
  diceRoll,
  kenoDraw,
  limboResult,
  minePositions,
  plinkoBucket,
  plinkoPath,
  sha256Hex,
} from '@gamezone/game-math';
import { OriginalsService } from '../src/games/originals/originals.service';
import { SeedPairService } from '../src/games/originals/seed-pair.service';
import { GameConfigService } from '../src/games/game-config.service';
import { LedgerService } from '../src/wallet/ledger.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { ConfigService } from '@nestjs/config';
import { GameModeService } from '../src/games/game-mode.service';
import { loadGameModeConfig } from '../src/config/game-mode.config';
import { cachedBalance, createPlayer, ledgerSum, passthroughCache, testPrisma } from './helpers/db';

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

describe('originals', () => {
  let prisma: PrismaClient;
  let seeds: SeedPairService;
  let originals: OriginalsService;

  beforeAll(async () => {
    prisma = testPrisma();
    await prisma.$connect();

    const service = prisma as unknown as PrismaService;
    seeds = new SeedPairService(service);
    originals = new OriginalsService(
      service,
      new LedgerService(service),
      new GameConfigService(service),
      seeds,
      passthroughCache(),
      normalModeOnly(service),
    );
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  describe('seed pairs', () => {
    it('issues a pair whose published hash matches the hidden server seed', async () => {
      const player = await createPlayer(prisma, 1_000n);
      const pair = await seeds.active(player.id);

      expect(sha256Hex(pair.serverSeed)).toBe(pair.serverSeedHash);
      expect(seeds.publicPair(pair)).not.toHaveProperty('serverSeed');
    });

    it('reuses the same pair until it is rotated', async () => {
      const player = await createPlayer(prisma, 1_000n);
      const first = await seeds.active(player.id);
      const second = await seeds.active(player.id);
      expect(second.id).toBe(first.id);
    });

    it('reveals the old server seed on rotation and starts a fresh nonce', async () => {
      const player = await createPlayer(prisma, 1_000n);
      const before = await seeds.active(player.id);
      await originals.dice(player.id, 100n, 50, 'UNDER');

      const { revealed, current } = await seeds.rotate(player.id);

      expect(revealed.serverSeed).toBe(before.serverSeed);
      expect(sha256Hex(revealed.serverSeed)).toBe(before.serverSeedHash);
      expect(revealed.betsPlayed).toBe(1);
      expect(current.serverSeedHash).not.toBe(before.serverSeedHash);
      expect(current.nonce).toBe(0);
    });

    it('withholds the server seed until the pair is rotated', async () => {
      const player = await createPlayer(prisma, 1_000n);
      const bet = await originals.dice(player.id, 100n, 50, 'UNDER');

      const before = await originals.verify(player.id, bet.betId);
      expect(before.serverSeed).toBeNull();

      await seeds.rotate(player.id);
      const after = await originals.verify(player.id, bet.betId);
      expect(after.serverSeed).not.toBeNull();
      expect(sha256Hex(after.serverSeed as string)).toBe(after.serverSeedHash);
    });

    it('will not show one player another player\'s bet', async () => {
      const mine = await createPlayer(prisma, 1_000n);
      const theirs = await createPlayer(prisma, 1_000n);
      const bet = await originals.dice(theirs.id, 100n, 50, 'UNDER');

      await expect(originals.verify(mine.id, bet.betId)).rejects.toThrow(/does not exist/);
    });

    it('advances the nonce once per bet', async () => {
      const player = await createPlayer(prisma, 10_000n);
      for (let i = 0; i < 5; i += 1) await originals.dice(player.id, 100n, 50, 'UNDER');

      const pair = await seeds.active(player.id);
      expect(pair.nonce).toBe(5);

      const history = await originals.history(player.id);
      expect(history.map((bet) => bet.nonce).sort()).toEqual([1, 2, 3, 4, 5]);
    });
  });

  describe('outcomes are reproducible from the seeds', () => {
    it('dice', async () => {
      const player = await createPlayer(prisma, 1_000n);
      const pair = await seeds.active(player.id);
      const bet = await originals.dice(player.id, 100n, 50, 'UNDER');

      const expected = diceRoll({
        serverSeed: pair.serverSeed,
        clientSeed: pair.clientSeed,
        nonce: bet.nonce,
      });
      expect((bet.outcome as { roll: number }).roll).toBe(expected);
    });

    it('limbo', async () => {
      const player = await createPlayer(prisma, 1_000n);
      const pair = await seeds.active(player.id);
      const bet = await originals.limbo(player.id, 100n, 2);

      const expected = limboResult({
        serverSeed: pair.serverSeed,
        clientSeed: pair.clientSeed,
        nonce: bet.nonce,
      });
      expect((bet.outcome as { result: number }).result).toBe(expected);
    });

    it('plinko', async () => {
      const player = await createPlayer(prisma, 1_000n);
      const pair = await seeds.active(player.id);
      const bet = await originals.plinko(player.id, 100n, 16, 'HIGH');

      const triple = { serverSeed: pair.serverSeed, clientSeed: pair.clientSeed, nonce: bet.nonce };
      expect((bet.outcome as { bucket: number }).bucket).toBe(plinkoBucket(plinkoPath(triple, 16)));
    });

    it('keno', async () => {
      const player = await createPlayer(prisma, 1_000n);
      const pair = await seeds.active(player.id);
      const bet = await originals.keno(player.id, 100n, [1, 2, 3], 'CLASSIC');

      const expected = kenoDraw({
        serverSeed: pair.serverSeed,
        clientSeed: pair.clientSeed,
        nonce: bet.nonce,
      });
      expect((bet.outcome as { draw: number[] }).draw).toEqual(expected);
    });

    it('mines, with a layout that does not react to which tiles are opened', async () => {
      const player = await createPlayer(prisma, 1_000n);
      const pair = await seeds.active(player.id);
      const bet = await originals.mines(player.id, 100n, 5, [0, 1, 2]);

      const expected = minePositions(
        { serverSeed: pair.serverSeed, clientSeed: pair.clientSeed, nonce: bet.nonce },
        5,
      );
      expect((bet.outcome as { mines: number[] }).mines).toEqual(expected);
    });
  });

  describe('stakes and payouts', () => {
    it('moves the balance by exactly stake and payout', async () => {
      const player = await createPlayer(prisma, 1_000n);
      const bet = await originals.plinko(player.id, 100n, 8, 'LOW');

      const expected = 1_000n - 100n + BigInt(bet.payout);
      expect(await cachedBalance(prisma, player.id)).toBe(expected);
      expect(await ledgerSum(prisma, player.id)).toBe(expected);
      expect(bet.balance).toBe(expected.toString());
    });

    it('writes one BET entry and, when it wins, one WIN entry', async () => {
      const player = await createPlayer(prisma, 1_000n);
      const bet = await originals.limbo(player.id, 100n, 1.01);

      expect(await prisma.ledgerEntry.count({ where: { userId: player.id, type: 'BET' } })).toBe(1);
      expect(await prisma.ledgerEntry.count({ where: { userId: player.id, type: 'WIN' } })).toBe(
        BigInt(bet.payout) > 0n ? 1 : 0,
      );
    });

    it('refuses a bet the balance cannot cover without recording it', async () => {
      const player = await createPlayer(prisma, 50n);

      await expect(originals.dice(player.id, 100n, 50, 'UNDER')).rejects.toThrow();
      expect(await cachedBalance(prisma, player.id)).toBe(50n);
      expect(await prisma.originalsBet.count({ where: { userId: player.id } })).toBe(0);
    });

    it('refuses bets outside the configured limits', async () => {
      const player = await createPlayer(prisma, 100_000n);
      await expect(originals.dice(player.id, 9n, 50, 'UNDER')).rejects.toThrow(/between 10/);
      await expect(originals.dice(player.id, 10_001n, 50, 'UNDER')).rejects.toThrow(/between 10/);
    });

    it('rejects an impossible dice target before taking the stake', async () => {
      const player = await createPlayer(prisma, 1_000n);
      await expect(originals.dice(player.id, 100n, 99.99, 'OVER')).rejects.toThrow();
      expect(await cachedBalance(prisma, player.id)).toBe(1_000n);
    });

    it('rejects duplicate keno picks and duplicate mine tiles', async () => {
      const player = await createPlayer(prisma, 1_000n);
      await expect(originals.keno(player.id, 100n, [1, 1], 'CLASSIC')).rejects.toThrow(/once/);
      await expect(originals.mines(player.id, 100n, 3, [0, 0])).rejects.toThrow(/once/);
      expect(await cachedBalance(prisma, player.id)).toBe(1_000n);
    });

    it('refuses to open more tiles than a mines board has safe squares', async () => {
      const player = await createPlayer(prisma, 1_000n);
      await expect(originals.mines(player.id, 100n, 24, [0, 1])).rejects.toThrow(/at most 1/);
    });
  });
});

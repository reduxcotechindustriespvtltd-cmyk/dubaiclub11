import { PrismaClient } from '@prisma/client';
import {
  andarBaharDeal,
  cardName,
  dragonTigerDeal,
  fortuneSpin,
  fortuneTable,
  lucky7Roll,
  rouletteSpin,
  slotLineWins,
  slotPayout,
  slotSpin,
  towerLayout,
  towerMultiplier,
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
 * The games added alongside the first five. They settle through the same path, so these
 * tests concentrate on what is specific to each: that the result follows from the seeds,
 * that the money moves by exactly the stake and the payout, and that a bet the rules do
 * not allow costs nothing.
 */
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

describe('tower, wheel, roulette and the card games', () => {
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

  async function tripleFor(userId: string, nonce: number) {
    const pair = await seeds.active(userId);
    return { serverSeed: pair.serverSeed, clientSeed: pair.clientSeed, nonce };
  }

  describe('outcomes are reproducible from the seeds', () => {
    it('dragon tower lays the tower out before the climb', async () => {
      const player = await createPlayer(prisma, 1_000n);
      const pair = await seeds.active(player.id);
      const bet = await originals.tower(player.id, 100n, 'HARD', [0, 0, 0]);

      const expected = towerLayout(
        { serverSeed: pair.serverSeed, clientSeed: pair.clientSeed, nonce: bet.nonce },
        'HARD',
      );
      expect((bet.outcome as { layout: number[][] }).layout).toEqual(expected);
    });

    it('the fortune wheel stops where the seeds say', async () => {
      const player = await createPlayer(prisma, 1_000n);
      const pair = await seeds.active(player.id);
      const bet = await originals.fortune(player.id, 100n, 20, 'MEDIUM');

      const expected = fortuneSpin(
        { serverSeed: pair.serverSeed, clientSeed: pair.clientSeed, nonce: bet.nonce },
        20,
      );
      const outcome = bet.outcome as { segment: number; multiplier: number };
      expect(outcome.segment).toBe(expected);
      expect(outcome.multiplier).toBe(fortuneTable(20, 'MEDIUM')[expected]);
    });

    it('roulette settles on the pocket the seeds drew', async () => {
      const player = await createPlayer(prisma, 1_000n);
      const pair = await seeds.active(player.id);
      const bet = await originals.roulette(player.id, [{ type: 'RED', amount: 100n }]);

      const expected = rouletteSpin({
        serverSeed: pair.serverSeed,
        clientSeed: pair.clientSeed,
        nonce: bet.nonce,
      });
      expect((bet.outcome as { pocket: number }).pocket).toBe(expected);
    });

    it('andar bahar deals the shuffle the seeds produced', async () => {
      const player = await createPlayer(prisma, 1_000n);
      const pair = await seeds.active(player.id);
      const bet = await originals.andarBahar(player.id, 100n, 'ANDAR');

      const expected = andarBaharDeal({
        serverSeed: pair.serverSeed,
        clientSeed: pair.clientSeed,
        nonce: bet.nonce,
      });
      const outcome = bet.outcome as { joker: string; winner: string };
      expect(outcome.joker).toBe(cardName(expected.joker));
      expect(outcome.winner).toBe(expected.winner);
    });

    it('dragon tiger turns the top two cards', async () => {
      const player = await createPlayer(prisma, 1_000n);
      const pair = await seeds.active(player.id);
      const bet = await originals.dragonTiger(player.id, 100n, 'TIE');

      const expected = dragonTigerDeal({
        serverSeed: pair.serverSeed,
        clientSeed: pair.clientSeed,
        nonce: bet.nonce,
      });
      const outcome = bet.outcome as { dragon: string; tiger: string };
      expect(outcome.dragon).toBe(cardName(expected.dragon));
      expect(outcome.tiger).toBe(cardName(expected.tiger));
    });

    it('lucky 7 rolls the dice the seeds rolled', async () => {
      const player = await createPlayer(prisma, 1_000n);
      const pair = await seeds.active(player.id);
      const bet = await originals.lucky7(player.id, 100n, 'UP');

      const expected = lucky7Roll({
        serverSeed: pair.serverSeed,
        clientSeed: pair.clientSeed,
        nonce: bet.nonce,
      });
      expect((bet.outcome as { dice: number[] }).dice).toEqual(expected);
    });

    it('the slot stops its reels where the seeds stopped them, and pays its own table', async () => {
      const player = await createPlayer(prisma, 1_000n);
      const pair = await seeds.active(player.id);
      const bet = await originals.slot(player.id, 'SLOT', 100n);

      const triple = { serverSeed: pair.serverSeed, clientSeed: pair.clientSeed, nonce: bet.nonce };
      const { grid, stops } = slotSpin(triple);
      const outcome = bet.outcome as { grid: number[][]; stops: number[] };
      expect(outcome.stops).toEqual(stops);
      expect(outcome.grid).toEqual(grid);
      expect(bet.payout).toBe(slotPayout(100n, slotLineWins(grid)).toString());
    });
  });

  describe('stakes and payouts', () => {
    it('pays a cleared tower the multiplier its ladder shows', async () => {
      const player = await createPlayer(prisma, 10_000n);
      // Climb the tiles the layout says are safe, so the climb is bound to clear.
      const triple = await tripleFor(player.id, (await seeds.active(player.id)).nonce + 1);
      const layout = towerLayout(triple, 'EASY');
      const path = layout.slice(0, 3).map((row) => row[0] as number);

      const bet = await originals.tower(player.id, 100n, 'EASY', path);
      expect((bet.outcome as { survived: boolean }).survived).toBe(true);
      expect(bet.multiplier).toBe(towerMultiplier('EASY', 3));
      expect(bet.payout).toBe(
        ((100n * BigInt(Math.round(bet.multiplier * 100))) / 100n).toString(),
      );
    });

    it('takes the whole roulette table as one stake and settles each chip on its own', async () => {
      const player = await createPlayer(prisma, 10_000n);
      const bet = await originals.roulette(player.id, [
        { type: 'RED', amount: 100n },
        { type: 'BLACK', amount: 100n },
        { type: 'STRAIGHT', selection: 7, amount: 50n },
      ]);

      expect(bet.amount).toBe('250');
      const won = (bet.outcome as { won: boolean[] }).won;
      expect(won).toHaveLength(3);
      // Red and black cannot both win, and on zero neither does.
      expect(won.filter((value, index) => value && index < 2).length).toBeLessThanOrEqual(1);

      const expected = 10_000n - 250n + BigInt(bet.payout);
      expect(await cachedBalance(prisma, player.id)).toBe(expected);
      expect(await ledgerSum(prisma, player.id)).toBe(expected);
    });

    it('moves the balance by exactly stake and payout on every new game', async () => {
      const player = await createPlayer(prisma, 10_000n);
      let expected = 10_000n;

      for (const bet of [
        () => originals.fortune(player.id, 100n, 10, 'LOW'),
        () => originals.andarBahar(player.id, 100n, 'BAHAR'),
        () => originals.dragonTiger(player.id, 100n, 'DRAGON'),
        () => originals.lucky7(player.id, 100n, 'DOWN'),
        () => originals.slot(player.id, 'SLOT', 100n),
      ]) {
        const settled = await bet();
        expected = expected - 100n + BigInt(settled.payout);
        expect(settled.balance).toBe(expected.toString());
      }

      expect(await cachedBalance(prisma, player.id)).toBe(expected);
      expect(await ledgerSum(prisma, player.id)).toBe(expected);
    });
  });

  describe('bets the rules do not allow cost nothing', () => {
    it('refuses a tower path that is taller than the tower', async () => {
      const player = await createPlayer(prisma, 1_000n);
      await expect(originals.tower(player.id, 100n, 'MASTER', [0, 0, 0, 0, 0, 0])).rejects.toThrow(
        /rows high/,
      );
      await expect(originals.tower(player.id, 100n, 'HARD', [2])).rejects.toThrow(/tiles 0 to 1/);
      expect(await cachedBalance(prisma, player.id)).toBe(1_000n);
    });

    it('refuses an empty or oversized roulette table, and a chip that names nothing', async () => {
      const player = await createPlayer(prisma, 100_000n);
      await expect(originals.roulette(player.id, [])).rejects.toThrow(/between 1 and 12/);
      await expect(
        originals.roulette(
          player.id,
          Array.from({ length: 13 }, () => ({ type: 'RED' as const, amount: 10n })),
        ),
      ).rejects.toThrow(/between 1 and 12/);
      await expect(
        originals.roulette(player.id, [{ type: 'DOZEN', selection: 4, amount: 10n }]),
      ).rejects.toThrow();
      await expect(originals.roulette(player.id, [{ type: 'RED', amount: 0n }])).rejects.toThrow(
        /stake/,
      );
      expect(await cachedBalance(prisma, player.id)).toBe(100_000n);
    });

    it('refuses a wheel that is not one of the wheels on offer', async () => {
      const player = await createPlayer(prisma, 1_000n);
      await expect(originals.fortune(player.id, 100n, 13, 'LOW')).rejects.toThrow();
      expect(await cachedBalance(prisma, player.id)).toBe(1_000n);
    });

    it('holds every new game to the configured bet limits', async () => {
      const player = await createPlayer(prisma, 100_000n);
      await expect(originals.lucky7(player.id, 9n, 'UP')).rejects.toThrow(/between 10/);
      await expect(originals.slot(player.id, 'SLOT', 10_001n)).rejects.toThrow(/between 10/);
    });
  });
});

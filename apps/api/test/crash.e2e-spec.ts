import { ConfigService } from '@nestjs/config';
import { PrismaClient } from '@prisma/client';
import { crashPoint, sha256Hex, verifyChainLink } from '@gamezone/game-math';
import { CrashService } from '../src/games/crash/crash.service';
import { CrashChainService, CHECKPOINT_INTERVAL } from '../src/games/crash/crash-chain.service';
import { GameConfigService } from '../src/games/game-config.service';
import { LedgerService } from '../src/wallet/ledger.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { GameModeService } from '../src/games/game-mode.service';
import { loadGameModeConfig } from '../src/config/game-mode.config';
import { cachedBalance, createPlayer, ledgerSum, testPrisma } from './helpers/db';

const SALT = 'test-public-salt';

/** A ConfigService that only knows the one key the chain service reads. */
const config = {
  getOrThrow: (key: string) => {
    if (key === 'crashSalt') return SALT;
    throw new Error(`unexpected key ${key}`);
  },
} as unknown as ConfigService;

/** Difficulty off, so these tests measure crash's own published return. */
function normalModeOnly(prisma: PrismaService): GameModeService {
  const settings = loadGameModeConfig();
  const config = { getOrThrow: () => ({ ...settings, enabled: false }) } as unknown as ConfigService;
  return new GameModeService(prisma, config);
}

describe('crash rounds', () => {
  let prisma: PrismaClient;
  let chain: CrashChainService;
  let crash: CrashService;

  beforeAll(async () => {
    prisma = testPrisma();
    await prisma.$connect();
    await prisma.crashBet.deleteMany();
    await prisma.crashRound.deleteMany();
    await prisma.crashChain.deleteMany();

    const service = prisma as unknown as PrismaService;
    chain = new CrashChainService(service, config);
    crash = new CrashService(
      service,
      new LedgerService(service),
      new GameConfigService(service),
      chain,
      normalModeOnly(service),
      // Config stub: these tests only need the crash ceiling, and reading the real one
      // would make them depend on whatever happens to be in the environment.
      { get: () => 50 } as unknown as ConfigService,
    );
    // Short chain: the checkpoint maths is what matters, not the length.
    await chain.ensureChain(CHECKPOINT_INTERVAL * 3);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  describe('the hash chain', () => {
    it('stores only checkpoints, not every hash', async () => {
      const active = await chain.active();
      const stored = await prisma.crashChainCheckpoint.count({
        where: { chainId: active?.id },
      });
      expect(active?.length).toBe(CHECKPOINT_INTERVAL * 3);
      expect(stored).toBe(3);
    });

    it('reconstructs any hash from the nearest checkpoint', async () => {
      const active = await chain.active();
      if (!active) throw new Error('no chain');

      const checkpoint = await prisma.crashChainCheckpoint.findUniqueOrThrow({
        where: { chainId_index: { chainId: active.id, index: CHECKPOINT_INTERVAL } },
      });

      // Hashing forward from the checkpoint must reach the same value the service returns.
      let expected = checkpoint.hash;
      for (let i = 0; i < 7; i += 1) expected = sha256Hex(expected);
      expect(await chain.hashAt(active, CHECKPOINT_INTERVAL + 7)).toBe(expected);
    });

    it('publishes a terminal hash that the first round played verifies against', async () => {
      const active = await chain.active();
      if (!active) throw new Error('no chain');
      const firstPlayed = await chain.hashAt(active, active.length - 1);
      expect(sha256Hex(firstPlayed)).toBe(active.terminalHash);
    });

    it('hands out rounds backwards so each one links to the previous', async () => {
      const first = await chain.takeNext();
      const second = await chain.takeNext();
      if (!first || !second) throw new Error('chain exhausted');

      expect(second.index).toBe(first.index - 1);
      expect(verifyChainLink(second.hash, first.hash)).toBe(true);
    });
  });

  describe('rounds and settlement', () => {
    async function runRound() {
      const round = await crash.openRound();
      if (!round) throw new Error('could not open a round');
      return round;
    }

    it('fixes the crash point before any bet is taken', async () => {
      const round = await runRound();
      expect(round.crashPoint).toBe(crashPoint(round.roundHash, round.salt));
      expect(round.status).toBe('BETTING');
    });

    it('never exposes the crash point while the round is live', async () => {
      const round = await runRound();
      const open = crash.publicRound(round);
      expect(open.crashPoint).toBeNull();
      expect(open.roundHash).toBeNull();

      await crash.startRound(round.period);
      const running = await prisma.crashRound.findUniqueOrThrow({ where: { id: round.id } });
      expect(crash.publicRound(running).crashPoint).toBeNull();

      await crash.crashRound(round.period);
      const crashed = await prisma.crashRound.findUniqueOrThrow({ where: { id: round.id } });
      expect(crash.publicRound(crashed).crashPoint).toBe(round.crashPoint);
    });

    it('takes the stake when the bet is placed and allows only one per round', async () => {
      const player = await createPlayer(prisma, 1_000n);
      const round = await runRound();

      const result = await crash.placeBet({
        userId: player.id,
        period: round.period,
        amount: 200n,
      });
      expect(result.balance).toBe(800n);

      await expect(
        crash.placeBet({ userId: player.id, period: round.period, amount: 100n }),
      ).rejects.toThrow(/already have a bet/);
    });

    it('refuses a bet once the round is running', async () => {
      const player = await createPlayer(prisma, 1_000n);
      const round = await runRound();
      await crash.startRound(round.period);

      await expect(
        crash.placeBet({ userId: player.id, period: round.period, amount: 100n }),
      ).rejects.toThrow(/Betting is closed/);
      expect(await cachedBalance(prisma, player.id)).toBe(1_000n);
    });

    it('honours an auto cash-out the round reached, even with the player gone', async () => {
      // Find a round that survives past 1.10x so the target is actually reachable.
      let round = await runRound();
      while ((round.crashPoint as number) < 1.5) round = await runRound();

      const player = await createPlayer(prisma, 1_000n);
      await crash.placeBet({
        userId: player.id,
        period: round.period,
        amount: 100n,
        autoCashOut: 1.1,
      });

      await crash.startRound(round.period);
      await crash.crashRound(round.period);
      const settlement = await crash.settle(round.period);

      expect(settlement?.winners).toBe(1);
      expect(await cachedBalance(prisma, player.id)).toBe(1_010n); // 1000 - 100 + 110
    });

    it('pays nothing when the round crashed below the auto cash-out', async () => {
      let round = await runRound();
      while ((round.crashPoint as number) > 5) round = await runRound();

      const player = await createPlayer(prisma, 1_000n);
      await crash.placeBet({
        userId: player.id,
        period: round.period,
        amount: 100n,
        autoCashOut: 50,
      });

      await crash.startRound(round.period);
      await crash.crashRound(round.period);
      await crash.settle(round.period);

      expect(await cachedBalance(prisma, player.id)).toBe(900n);
    });

    it('refuses a cash-out above the crash point', async () => {
      let round = await runRound();
      while ((round.crashPoint as number) > 1.2) round = await runRound();

      const player = await createPlayer(prisma, 1_000n);
      await crash.placeBet({ userId: player.id, period: round.period, amount: 100n });

      const startedAt = new Date();
      await crash.startRound(round.period, startedAt);

      // Far enough past the start that the curve is well beyond this round's crash point.
      const tooLate = new Date(startedAt.getTime() + 60_000);
      await expect(crash.cashOut(player.id, round.period, tooLate)).rejects.toThrow(
        /already crashed/,
      );
    });

    it('never pays twice when settlement is repeated', async () => {
      let round = await runRound();
      while ((round.crashPoint as number) < 1.5) round = await runRound();

      const player = await createPlayer(prisma, 1_000n);
      await crash.placeBet({
        userId: player.id,
        period: round.period,
        amount: 100n,
        autoCashOut: 1.2,
      });

      await crash.startRound(round.period);
      await crash.crashRound(round.period);
      await crash.settle(round.period);
      const afterFirst = await cachedBalance(prisma, player.id);

      await crash.settle(round.period);
      await crash.settle(round.period);

      expect(await cachedBalance(prisma, player.id)).toBe(afterFirst);
      expect(await ledgerSum(prisma, player.id)).toBe(afterFirst);
      expect(
        await prisma.ledgerEntry.count({ where: { userId: player.id, type: 'WIN' } }),
      ).toBe(1);
    });
  });
});

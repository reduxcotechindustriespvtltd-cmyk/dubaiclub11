import { PrismaClient } from '@prisma/client';
import {
  colourResult,
  createCommitment,
  roundWindowAt,
  DEFAULT_COLOUR_PAYOUTS,
} from '@gamezone/game-math';
import { ColourService } from '../src/games/colour/colour.service';
import { GameConfigService } from '../src/games/game-config.service';
import { LedgerService } from '../src/wallet/ledger.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { cachedBalance, createPlayer, ledgerSum, testPrisma } from './helpers/db';

describe('colour prediction rounds', () => {
  let prisma: PrismaClient;
  let colour: ColourService;

  /** Opens a round far enough in the future that betting is still allowed. */
  async function openFutureRound(offsetMinutes = 10) {
    const at = new Date(Date.now() + offsetMinutes * 60_000);
    const window = roundWindowAt('1m', at);
    return colour.openRound(window, 'M1');
  }

  beforeAll(async () => {
    prisma = testPrisma();
    await prisma.$connect();
    // Scoped cleanup only: a full truncate here would pull tables out from under any
    // other suite sharing this database.
    await prisma.round.deleteMany();

    const service = prisma as unknown as PrismaService;
    colour = new ColourService(service, new LedgerService(service), new GameConfigService(service));
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('commits to a seed hash without revealing the seed', async () => {
    const round = await openFutureRound();
    const published = colour.publicRound(round);

    expect(published.seedHash).toMatch(/^[0-9a-f]{64}$/);
    expect(published.seed).toBeNull();
    expect(published.result).toBeNull();
    expect(published.status).toBe('OPEN');
  });

  it('is idempotent when the same round is opened twice', async () => {
    const at = new Date(Date.now() + 20 * 60_000);
    const window = roundWindowAt('1m', at);

    const first = await colour.openRound(window, 'M1');
    const second = await colour.openRound(window, 'M1');

    expect(second.id).toBe(first.id);
    expect(second.seedHash).toBe(first.seedHash);
  });

  it('copies the payouts onto the round so a later config change cannot alter it', async () => {
    const round = await openFutureRound(30);
    expect(round.payouts).toEqual(DEFAULT_COLOUR_PAYOUTS);
  });

  it('takes the stake at the moment the bet is placed', async () => {
    const player = await createPlayer(prisma, 1_000n);
    const round = await openFutureRound(40);

    const result = await colour.placeBet({
      userId: player.id,
      mode: 'M1',
      period: round.period,
      pick: 'GREEN',
      amount: 250n,
    });

    expect(result.balance).toBe(750n);
    expect(await cachedBalance(prisma, player.id)).toBe(750n);

    const refreshed = await prisma.round.findUniqueOrThrow({ where: { id: round.id } });
    expect(refreshed.betCount).toBe(1);
    expect(refreshed.totalStaked).toBe(250n);
  });

  it('refuses a bet outside the configured limits', async () => {
    const player = await createPlayer(prisma, 100_000n);
    const round = await openFutureRound(50);

    await expect(
      colour.placeBet({
        userId: player.id,
        mode: 'M1',
        period: round.period,
        pick: 'RED',
        amount: 9n,
      }),
    ).rejects.toThrow(/between 10 and 10000/);

    await expect(
      colour.placeBet({
        userId: player.id,
        mode: 'M1',
        period: round.period,
        pick: 'RED',
        amount: 10_001n,
      }),
    ).rejects.toThrow(/between 10 and 10000/);
  });

  it('refuses a bet once the round has locked', async () => {
    const player = await createPlayer(prisma, 1_000n);
    const round = await openFutureRound(60);

    await expect(
      colour.placeBet({
        userId: player.id,
        mode: 'M1',
        period: round.period,
        pick: 'GREEN',
        amount: 100n,
        now: round.locksAt,
      }),
    ).rejects.toThrow(/Betting is closed/);

    expect(await cachedBalance(prisma, player.id)).toBe(1_000n);
  });

  it('pays every winning pick and nothing to the rest', async () => {
    const round = await openFutureRound(70);
    const digit = colourResult(round.seed as string, round.period).digit;

    // One player per pick, so each settles independently.
    const picks = ['GREEN', 'RED', 'VIOLET', 'BIG', 'SMALL', String(digit)] as const;
    const players = [];
    for (const pick of picks) {
      const player = await createPlayer(prisma, 1_000n);
      await colour.placeBet({
        userId: player.id,
        mode: 'M1',
        period: round.period,
        pick: pick as never,
        amount: 100n,
      });
      players.push({ player, pick });
    }

    const summary = await colour.settleRound(round.period);
    expect(summary).not.toBeNull();
    expect(summary?.digit).toBe(digit);

    const expected: Record<string, bigint> = {
      GREEN: digit === 5 ? 150n : [1, 3, 7, 9].includes(digit) ? 200n : 0n,
      RED: digit === 0 ? 150n : [2, 4, 6, 8].includes(digit) ? 200n : 0n,
      VIOLET: digit === 0 || digit === 5 ? 450n : 0n,
      BIG: digit >= 5 ? 196n : 0n,
      SMALL: digit <= 4 ? 196n : 0n,
      [String(digit)]: 900n,
    };

    for (const { player, pick } of players) {
      const payout = expected[pick] ?? 0n;
      expect(await cachedBalance(prisma, player.id)).toBe(900n + payout);
      expect(await ledgerSum(prisma, player.id)).toBe(900n + payout);
    }
  });

  it('never pays twice when settlement is repeated', async () => {
    const round = await openFutureRound(80);
    const player = await createPlayer(prisma, 1_000n);
    const digit = colourResult(round.seed as string, round.period).digit;
    const winningPick = String(digit);

    await colour.placeBet({
      userId: player.id,
      mode: 'M1',
      period: round.period,
      pick: winningPick as never,
      amount: 100n,
    });

    await colour.settleRound(round.period);
    const afterFirst = await cachedBalance(prisma, player.id);
    expect(afterFirst).toBe(1_800n); // 1000 - 100 stake + 900 payout

    await colour.settleRound(round.period);
    await colour.settleRound(round.period);

    expect(await cachedBalance(prisma, player.id)).toBe(afterFirst);
    expect(await ledgerSum(prisma, player.id)).toBe(afterFirst);
    expect(await prisma.ledgerEntry.count({ where: { userId: player.id, type: 'WIN' } })).toBe(1);
  });

  it('reveals the seed only after settlement, and it verifies against the commitment', async () => {
    const round = await openFutureRound(90);

    expect(colour.publicRound(round).seed).toBeNull();
    await colour.settleRound(round.period);

    const verification = await colour.verify(round.period);
    expect(verification.hashMatches).toBe(true);
    expect(verification.matches).toBe(true);
    expect(verification.recomputedResult).toBe(verification.storedResult);

    const settled = await prisma.round.findUniqueOrThrow({ where: { period: round.period } });
    expect(colour.publicRound(settled).seed).toBe(round.seed);
  });

  it('refuses to verify a round that has not been revealed', async () => {
    const round = await openFutureRound(100);
    await expect(colour.verify(round.period)).rejects.toThrow(/not been revealed/);
  });

  it('produces the same digit the published seed implies, for many rounds', async () => {
    for (let i = 0; i < 25; i += 1) {
      const round = await openFutureRound(200 + i);
      await colour.settleRound(round.period);
      const settled = await prisma.round.findUniqueOrThrow({ where: { period: round.period } });

      const { seed, seedHash, result } = settled;
      const { digit } = colourResult(seed as string, settled.period);
      expect(digit).toBe(result);
      expect(createCommitment).toBeDefined();
      expect(require('node:crypto').createHash('sha256').update(seed as string).digest('hex')).toBe(
        seedHash,
      );
    }
  });
});

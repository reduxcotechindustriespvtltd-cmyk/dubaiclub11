import { PrismaClient } from '@prisma/client';
import { DEFAULT_WHEEL, wheelPrize } from '@gamezone/game-math';
import { GameConfigService } from '../src/games/game-config.service';
import { LedgerService } from '../src/wallet/ledger.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { SeedPairService } from '../src/games/originals/seed-pair.service';
import { WheelService } from '../src/wheel/wheel.service';
import { cachedBalance, createPlayer, ledgerSum, testPrisma } from './helpers/db';

describe('invite wheel', () => {
  let prisma: PrismaClient;
  let wheel: WheelService;

  /** Gives `count` referred friends to a player, which is what buys spins. */
  async function inviteFriends(userId: string, count: number) {
    for (let index = 0; index < count; index += 1) {
      const friend = await createPlayer(prisma);
      await prisma.user.update({ where: { id: friend.id }, data: { referredById: userId } });
    }
  }

  beforeAll(() => {
    prisma = testPrisma();
    const service = prisma as unknown as PrismaService;
    wheel = new WheelService(
      service,
      new LedgerService(service),
      new SeedPairService(service),
      new GameConfigService(service),
    );
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('gives no spins to a player who has invited nobody', async () => {
    const player = await createPlayer(prisma);
    const state = await wheel.state(player.id);

    expect(state.spinsAvailable).toBe(0);
    await expect(wheel.spin(player.id)).rejects.toThrow(/No spins left/);
  });

  it('gives a spin for each friend who joins', async () => {
    const player = await createPlayer(prisma);
    await inviteFriends(player.id, 3);

    expect((await wheel.state(player.id)).spinsAvailable).toBe(3);
  });

  it('pays the segment it landed on, through the ledger', async () => {
    const player = await createPlayer(prisma, 100n);
    await inviteFriends(player.id, 1);

    const result = await wheel.spin(player.id);
    const prize = BigInt(result.Rupees);

    expect(DEFAULT_WHEEL.map((segment) => segment.Rupees)).toContain(Number(prize));
    expect(BigInt(result.balance)).toBe(100n + prize);
    expect(await ledgerSum(prisma, player.id)).toBe(100n + prize);
    expect(await cachedBalance(prisma, player.id)).toBe(100n + prize);
  });

  it('spends the spin, so the same referral cannot be spun twice', async () => {
    const player = await createPlayer(prisma);
    await inviteFriends(player.id, 1);

    await wheel.spin(player.id);

    expect((await wheel.state(player.id)).spinsAvailable).toBe(0);
    await expect(wheel.spin(player.id)).rejects.toThrow(/No spins left/);
  });

  it('lands where the published algorithm says it lands', async () => {
    const player = await createPlayer(prisma);
    await inviteFriends(player.id, 1);

    const before = await wheel.state(player.id);
    const result = await wheel.spin(player.id);

    // Recompute it the way the verification page would, from the revealed seed.
    const pair = await prisma.seedPair.findFirstOrThrow({
      where: { userId: player.id, active: true },
    });
    const expected = wheelPrize(
      {
        serverSeed: pair.serverSeed,
        clientSeed: before.fairness.clientSeed,
        nonce: before.fairness.nextNonce,
      },
      [...DEFAULT_WHEEL],
    );

    expect(result.segmentIndex).toBe(expected.index);
    expect(BigInt(result.Rupees)).toBe(expected.Rupees);
  });

  it('records the spin against the seeds that decided it', async () => {
    const player = await createPlayer(prisma);
    await inviteFriends(player.id, 1);
    const result = await wheel.spin(player.id);

    const stored = await prisma.wheelSpin.findUniqueOrThrow({ where: { id: result.spinId } });
    expect(stored.serverSeedHash).toBe(result.fairness.serverSeedHash);
    expect(stored.nonce).toBe(result.fairness.nonce);
    expect(stored.segmentIndex).toBe(result.segmentIndex);
  });

  it('moves the nonce on, so two spins cannot repeat a result', async () => {
    const player = await createPlayer(prisma);
    await inviteFriends(player.id, 2);

    const first = await wheel.spin(player.id);
    const second = await wheel.spin(player.id);

    expect(second.fairness.nonce).toBe(first.fairness.nonce + 1);
  });

  it('falls back to the default wheel when the configured one is nonsense', async () => {
    await prisma.gameConfig.create({
      data: { game: 'wheel', key: 'segments', value: [{ Rupees: -5, weight: 0 }] },
    });

    // A bad edit must not take the wheel down, and must never pay a negative prize.
    const segments = await wheel.segments();
    expect(segments).toEqual([...DEFAULT_WHEEL]);

    await prisma.gameConfig.deleteMany({ where: { game: 'wheel', key: 'segments' } });
  });
});

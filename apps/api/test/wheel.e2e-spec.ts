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

  /** Ages every spin this player has taken, so the daily reset can be tested at once. */
  async function ageSpins(userId: string, hours: number) {
    const spins = await prisma.wheelSpin.findMany({ where: { userId } });
    for (const spin of spins) {
      await prisma.wheelSpin.update({
        where: { id: spin.id },
        data: { createdAt: new Date(spin.createdAt.getTime() - hours * 3_600_000) },
      });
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

  it('gives a player who has invited nobody the free daily spin, and no more', async () => {
    const player = await createPlayer(prisma);
    const state = await wheel.state(player.id);

    expect(state.spinsAvailable).toBe(1);
    expect(state.dailySpin.available).toBe(true);
    expect(state.spinsFromReferrals).toBe(0);

    await wheel.spin(player.id);

    const after = await wheel.state(player.id);
    expect(after.spinsAvailable).toBe(0);
    expect(after.dailySpin.available).toBe(false);
    expect(after.dailySpin.readyAt).not.toBeNull();
    await expect(wheel.spin(player.id)).rejects.toThrow(/No spins left/);
  });

  it('gives a spin for each friend who joins, on top of the free one', async () => {
    const player = await createPlayer(prisma);
    await inviteFriends(player.id, 3);

    const state = await wheel.state(player.id);
    expect(state.spinsFromReferrals).toBe(3);
    expect(state.spinsAvailable).toBe(4);
  });

  it('spends the free spin before an earned one, and gives it back after the reset', async () => {
    const player = await createPlayer(prisma);
    await inviteFriends(player.id, 1);

    // Free first: it is the one that expires, so spending the referral spin while it
    // sat unused would cost the player a spin for nothing.
    const first = await wheel.spin(player.id);
    expect(first.source).toBe('DAILY');

    const between = await wheel.state(player.id);
    expect(between.spinsFromReferrals).toBe(1);
    expect(between.dailySpin.available).toBe(false);

    const second = await wheel.spin(player.id);
    expect(second.source).toBe('REFERRAL');
    expect((await wheel.state(player.id)).spinsAvailable).toBe(0);

    // A day later the free one is back, and only the free one.
    await ageSpins(player.id, 25);
    const next = await wheel.state(player.id);
    expect(next.dailySpin.available).toBe(true);
    expect(next.spinsFromReferrals).toBe(0);
    expect(next.spinsAvailable).toBe(1);
  });

  it('does not hand the free spin back before the reset has passed', async () => {
    const player = await createPlayer(prisma);
    await wheel.spin(player.id);

    await ageSpins(player.id, 23);
    expect((await wheel.state(player.id)).dailySpin.available).toBe(false);
    await expect(wheel.spin(player.id)).rejects.toThrow(/No spins left/);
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

    // Two spins: the free daily one, then the referral it was earned for.
    await wheel.spin(player.id);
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

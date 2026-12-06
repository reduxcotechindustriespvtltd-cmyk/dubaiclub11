import { ConfigService } from '@nestjs/config';
import { PrismaClient } from '@prisma/client';
import { createHmac } from 'node:crypto';
import { DemoProvider } from '../src/providers/demo.provider';
import { ProvidersService } from '../src/providers/providers.service';
import { GameConfigService } from '../src/games/game-config.service';
import { LedgerService } from '../src/wallet/ledger.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { cachedBalance, createPlayer, ledgerSum, testPrisma } from './helpers/db';

const SECRET = 'demo-provider-secret';
const LAUNCH = 'https://demo.example/launch';

const config = {
  get: (key: string) => {
    if (key === 'providers.demo.secret') return SECRET;
    if (key === 'providers.demo.launchUrl') return LAUNCH;
    return undefined;
  },
  getOrThrow: () => {
    throw new Error('unexpected');
  },
} as unknown as ConfigService;

/** Signs a body the way the demo supplier does. */
function sign(body: unknown) {
  return { 'x-demo-signature': createHmac('sha256', SECRET).update(JSON.stringify(body)).digest('hex') };
}

describe('supplier games', () => {
  let prisma: PrismaClient;
  let providers: ProvidersService;
  let adapter: DemoProvider;
  let ledger: LedgerService;

  async function openSession(balance = 5_000n) {
    const player = await createPlayer(prisma, balance);
    const launch = await providers.launch(player.id, 'spec-demo-game', '/');
    return { player, token: launch.token, url: launch.url };
  }

  /** One wallet call, signed, parsed and handled exactly as the controller does it. */
  async function call(body: Record<string, unknown>) {
    if (!adapter.verifySignature(sign(body), body)) return { error: 'BAD_SIGNATURE' as const };
    const parsed = adapter.parseWalletRequest(body);
    if (!parsed) return { error: 'MALFORMED' as const };
    return providers.wallet(parsed);
  }

  beforeAll(async () => {
    prisma = testPrisma();
    const service = prisma as unknown as PrismaService;
    ledger = new LedgerService(service);
    providers = new ProvidersService(service, ledger, new GameConfigService(service), config);
    adapter = new DemoProvider(SECRET, LAUNCH);

    const vendor = await prisma.gameVendor.upsert({
      where: { code: 'DEMO' },
      update: { enabled: true, maintenance: false },
      create: { code: 'DEMO', name: 'Demo Supplier', section: 'slot' },
    });
    await prisma.gameCatalogEntry.upsert({
      where: { slug: 'spec-demo-game' },
      update: { vendorId: vendor.id, enabled: true, maintenance: false },
      create: {
        slug: 'spec-demo-game',
        name: 'Demo Game',
        category: 'slot',
        gameCode: 'DG-1',
        vendorId: vendor.id,
      },
    });
  });

  afterAll(async () => {
    await prisma.gameCatalogEntry.deleteMany({ where: { slug: 'spec-demo-game' } });
    await prisma.gameVendor.deleteMany({ where: { code: 'DEMO' } });
    await prisma.$disconnect();
  });

  it('opens a game with a signed launch URL carrying a session token', async () => {
    const { token, url } = await openSession();

    expect(url).toContain(`${LAUNCH}?`);
    expect(url).toContain(`token=${token}`);
    expect(url).toContain('game=DG-1');
    expect(url).toContain('sig=');
  });

  it('refuses a wallet call that is not signed by the supplier', async () => {
    const { token } = await openSession();
    const body = { operation: 'bet', token, reference: 'r1', amount: '100' };

    expect(adapter.verifySignature({ 'x-demo-signature': 'nope' }, body)).toBe(false);
    expect(adapter.verifySignature({}, body)).toBe(false);
    // The same body, signed properly, is accepted — so it is the signature being judged.
    expect(adapter.verifySignature(sign(body), body)).toBe(true);
  });

  it('takes a stake, pays a win, and leaves the ledger consistent', async () => {
    const { player, token } = await openSession(1_000n);

    const bet = await call({ operation: 'bet', token, reference: 'b1', amount: '400', roundRef: 'round-1' });
    expect(bet.reply?.balance).toBe(600n);

    const win = await call({ operation: 'win', token, reference: 'w1', amount: '950', roundRef: 'round-1' });
    expect(win.reply?.balance).toBe(1_550n);

    expect(await ledgerSum(prisma, player.id)).toBe(1_550n);
    expect(await cachedBalance(prisma, player.id)).toBe(1_550n);
  });

  it('treats a retried call as the same call', async () => {
    const { player, token } = await openSession(1_000n);
    const body = { operation: 'bet', token, reference: 'retry-1', amount: '250' };

    const first = await call(body);
    const second = await call(body);

    expect(first.reply?.balance).toBe(750n);
    expect(second.reply?.balance).toBe(750n);
    expect(await ledgerSum(prisma, player.id)).toBe(750n);
  });

  it('refuses a stake the player cannot cover, and moves nothing', async () => {
    const { player, token } = await openSession(100n);

    const result = await call({ operation: 'bet', token, reference: 'too-big', amount: '900' });

    expect(result.error).toBe('INSUFFICIENT_FUNDS');
    expect(await ledgerSum(prisma, player.id)).toBe(100n);
  });

  it('puts a stake back on a rollback, once however often it is asked', async () => {
    const { player, token } = await openSession(1_000n);
    await call({ operation: 'bet', token, reference: 'b2', amount: '300' });

    const first = await call({ operation: 'rollback', token, reference: 'rb1', amount: '0', undoes: 'b2' });
    const again = await call({ operation: 'rollback', token, reference: 'rb2', amount: '0', undoes: 'b2' });

    expect(first.reply?.balance).toBe(1_000n);
    expect(again.reply?.balance).toBe(1_000n);
    expect(await ledgerSum(prisma, player.id)).toBe(1_000n);
  });

  it('refuses to roll back something it never did', async () => {
    const { token } = await openSession();
    const result = await call({ operation: 'rollback', token, reference: 'rb3', amount: '0', undoes: 'never' });
    expect(result.error).toBe('UNKNOWN_REFERENCE');
  });

  it('refuses a call on an expired session', async () => {
    const { token } = await openSession();
    await prisma.providerSession.update({
      where: { token },
      data: { expiresAt: new Date(Date.now() - 1_000) },
    });

    const result = await call({ operation: 'bet', token, reference: 'late', amount: '100' });
    expect(result.error).toBe('SESSION_EXPIRED');
  });

  it('tells a malformed call apart from a forged one', async () => {
    const { token } = await openSession();
    // Signed correctly, but the amount is not a whole number of Rupees.
    const body = { operation: 'bet', token, reference: 'bad-amount', amount: '12.5' };

    expect(adapter.verifySignature(sign(body), body)).toBe(true);
    expect(adapter.parseWalletRequest(body)).toBeNull();
  });

  it('refuses an unknown session', async () => {
    const result = await call({ operation: 'balance', token: 'not-a-token', reference: 'x', amount: '0' });
    expect(result.error).toBe('UNKNOWN_SESSION');
  });

  it('will not open a game whose supplier is in maintenance', async () => {
    const player = await createPlayer(prisma);
    await prisma.gameVendor.update({ where: { code: 'DEMO' }, data: { maintenance: true } });

    await expect(providers.launch(player.id, 'spec-demo-game', '/')).rejects.toThrow(/unavailable/);

    await prisma.gameVendor.update({ where: { code: 'DEMO' }, data: { maintenance: false } });
  });

  it('will not open a supplier game with no credentials configured here', async () => {
    const bare = new ProvidersService(
      prisma as unknown as PrismaService,
      ledger,
      new GameConfigService(prisma as unknown as PrismaService),
      { get: () => undefined, getOrThrow: () => undefined } as unknown as ConfigService,
    );
    const player = await createPlayer(prisma);

    await expect(bare.launch(player.id, 'spec-demo-game', '/')).rejects.toThrow(/credentials/);
  });
});

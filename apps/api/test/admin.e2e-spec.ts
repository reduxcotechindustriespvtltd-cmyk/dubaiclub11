import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { authenticator } from 'otplib';
import { AdminAuthService } from '../src/admin/admin-auth.service';
import { AdminService } from '../src/admin/admin.service';
import { AuditService } from '../src/admin/audit.service';
import { EconomyService } from '../src/common/economy.service';
import { GameConfigService } from '../src/games/game-config.service';
import { LedgerService } from '../src/wallet/ledger.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { cachedBalance, createPlayer, ledgerSum, testPrisma } from './helpers/db';

const ADMIN_SECRET = 'test-admin-secret';

const config = {
  getOrThrow: (key: string) => {
    if (key === 'adminJwtSecret') return ADMIN_SECRET;
    throw new Error(`unexpected key ${key}`);
  },
  get: () => undefined,
} as unknown as ConfigService;

describe('admin', () => {
  let prisma: PrismaClient;
  let auth: AdminAuthService;
  let admin: AdminService;
  let audit: AuditService;

  async function makeAdmin(email: string, confirmed: boolean) {
    const secret = authenticator.generateSecret();
    return prisma.adminUser.create({
      data: {
        email,
        name: 'Test Admin',
        role: 'OWNER',
        passwordHash: await bcrypt.hash('correct-horse', 4),
        totpSecret: confirmed ? secret : null,
        totpConfirmedAt: confirmed ? new Date() : null,
      },
    });
  }

  const context = { adminId: null as string | null, ip: '127.0.0.1' };

  beforeAll(async () => {
    prisma = testPrisma();
    await prisma.$connect();
    await prisma.auditLog.deleteMany();
    await prisma.adminUser.deleteMany();

    const service = prisma as unknown as PrismaService;
    const ledger = new LedgerService(service);
    audit = new AuditService(service);
    auth = new AdminAuthService(service, new JwtService({}), config, audit);
    admin = new AdminService(
      service,
      ledger,
      audit,
      new EconomyService(service),
      new GameConfigService(service),
    );
  });

  afterAll(async () => {
    await prisma.gameConfig.deleteMany({ where: { game: { startsWith: 'test-' } } });
    await prisma.$disconnect();
  });

  describe('sign-in', () => {
    it('requires two-factor enrolment before anything else', async () => {
      const account = await makeAdmin('enrol@test.local', false);
      const result = await auth.login('enrol@test.local', 'correct-horse', undefined);

      expect(result.status).toBe('ENROLMENT_REQUIRED');
      expect(account.totpConfirmedAt).toBeNull();
    });

    it('asks for a code once enrolled, and refuses a wrong one', async () => {
      const account = await makeAdmin('coded@test.local', true);

      expect((await auth.login('coded@test.local', 'correct-horse', undefined)).status).toBe(
        'TOTP_REQUIRED',
      );
      await expect(
        auth.login('coded@test.local', 'correct-horse', '000000'),
      ).rejects.toThrow(/incorrect/);

      const valid = authenticator.generate(account.totpSecret as string);
      const ok = await auth.login('coded@test.local', 'correct-horse', valid);
      expect(ok.status).toBe('OK');
    });

    it('gives the same message for a wrong password and an unknown account', async () => {
      await makeAdmin('known@test.local', true);

      const wrongPassword = await auth
        .login('known@test.local', 'nope', '000000')
        .catch((error: Error) => error.message);
      const unknown = await auth
        .login('nobody@test.local', 'nope', '000000')
        .catch((error: Error) => error.message);

      expect(wrongPassword).toBe(unknown);
    });

    it('records a failed two-factor attempt', async () => {
      const account = await makeAdmin('watched@test.local', true);
      await auth.login('watched@test.local', 'correct-horse', '000000').catch(() => undefined);

      const entries = await audit.list({ adminId: account.id, action: 'admin.login.failed' });
      expect(entries).toHaveLength(1);
    });

    it('refuses a disabled account', async () => {
      const account = await makeAdmin('gone@test.local', true);
      await prisma.adminUser.update({
        where: { id: account.id },
        data: { disabledAt: new Date() },
      });

      await expect(
        auth.login('gone@test.local', 'correct-horse', authenticator.generate(account.totpSecret as string)),
      ).rejects.toThrow(/disabled/);
    });

    it('completes enrolment only with a valid code', async () => {
      const account = await makeAdmin('setup@test.local', false);
      const { secret } = await auth.beginEnrolment(account.id);

      await expect(auth.confirmEnrolment(account.id, '000000')).rejects.toThrow(/not valid/);

      const done = await auth.confirmEnrolment(account.id, authenticator.generate(secret));
      expect(done.accessToken).toBeTruthy();
      await expect(auth.beginEnrolment(account.id)).rejects.toThrow(/already set up/);
    });
  });

  describe('coin adjustments', () => {
    it('moves coins through the ledger and records who and why', async () => {
      const operator = await makeAdmin('ops@test.local', true);
      const player = await createPlayer(prisma, 1_000n);

      const result = await admin.adjustCoins(
        player.id,
        { amount: '250', reason: 'Goodwill after a failed round' },
        { ...context, adminId: operator.id },
      );

      expect(result.balance).toBe('1250');
      expect(await cachedBalance(prisma, player.id)).toBe(1_250n);
      expect(await ledgerSum(prisma, player.id)).toBe(1_250n);

      const entry = await prisma.ledgerEntry.findUniqueOrThrow({
        where: { id: result.ledgerEntryId },
      });
      expect(entry.type).toBe('ADMIN_ADJUST');
      expect(entry.reason).toBe('Goodwill after a failed round');
      expect(entry.createdById).toBe(operator.id);

      const log = await audit.list({ entityId: player.id, action: 'user.coins.adjust' });
      expect(log[0]?.before).toEqual({ balance: '1000' });
      expect(log[0]?.after).toEqual({ balance: '1250' });
    });

    it('can take coins back, but never below zero', async () => {
      const operator = await makeAdmin('clawback@test.local', true);
      const player = await createPlayer(prisma, 100n);

      await expect(
        admin.adjustCoins(
          player.id,
          { amount: '-500', reason: 'Reversing a duplicated reward' },
          { ...context, adminId: operator.id },
        ),
      ).rejects.toThrow();

      expect(await cachedBalance(prisma, player.id)).toBe(100n);
    });

    it('refuses an adjustment of zero', async () => {
      const player = await createPlayer(prisma, 100n);
      await expect(
        admin.adjustCoins(player.id, { amount: '0', reason: 'does nothing at all' }, context),
      ).rejects.toThrow(/does nothing/);
    });

    it('leaves no audit entry when the adjustment itself fails', async () => {
      const operator = await makeAdmin('rollback@test.local', true);
      const player = await createPlayer(prisma, 10n);

      await admin
        .adjustCoins(
          player.id,
          { amount: '-999', reason: 'This one cannot succeed' },
          { ...context, adminId: operator.id },
        )
        .catch(() => undefined);

      // The audit row is written in the same transaction as the change it describes.
      const log = await audit.list({ adminId: operator.id });
      expect(log).toEqual([]);
    });
  });

  describe('blocking', () => {
    it('blocks with a reason and ends every open session', async () => {
      const operator = await makeAdmin('blocker@test.local', true);
      const player = await createPlayer(prisma, 100n);

      await prisma.refreshToken.create({
        data: {
          userId: player.id,
          tokenHash: `hash-${player.id}`,
          expiresAt: new Date(Date.now() + 86_400_000),
        },
      });

      await admin.setBlocked(
        player.id,
        { blocked: true, reason: 'Suspected multi-accounting' },
        { ...context, adminId: operator.id },
      );

      const after = await prisma.user.findUniqueOrThrow({ where: { id: player.id } });
      expect(after.status).toBe('BLOCKED');
      expect(after.blockedReason).toBe('Suspected multi-accounting');

      const sessions = await prisma.refreshToken.findMany({ where: { userId: player.id } });
      expect(sessions.every((token) => token.revokedAt !== null)).toBe(true);
    });

    it('clears the reason on unblock', async () => {
      const player = await createPlayer(prisma, 100n);
      await admin.setBlocked(player.id, { blocked: true, reason: 'Temporary hold' }, context);
      await admin.setBlocked(player.id, { blocked: false, reason: 'Reviewed and cleared' }, context);

      const after = await prisma.user.findUniqueOrThrow({ where: { id: player.id } });
      expect(after.status).toBe('ACTIVE');
      expect(after.blockedReason).toBeNull();
    });
  });

  describe('configuration', () => {
    // A made-up game name: writing real config here would change the limits and payouts
    // every other suite reads, which is exactly the coupling this service is meant to have.
    const GAME = 'test-only-game';

    afterEach(async () => {
      await prisma.gameConfig.deleteMany({ where: { game: GAME } });
    });

    it('versions a change instead of editing the old value', async () => {
      const operator = await makeAdmin('config@test.local', true);
      const audited = { ...context, adminId: operator.id };

      await admin.setConfig({ game: GAME, key: 'payouts', value: { size: 1.96 } }, audited);
      await admin.setConfig({ game: GAME, key: 'payouts', value: { size: 1.9 } }, audited);

      const history = await admin.configHistory(GAME, 'payouts');
      expect(history).toHaveLength(2);
      expect(history[0]?.value).toEqual({ size: 1.9 });
      expect(history[1]?.value).toEqual({ size: 1.96 });
    });

    it('records the previous value alongside the new one', async () => {
      const operator = await makeAdmin('history@test.local', true);
      const audited = { ...context, adminId: operator.id };

      await admin.setConfig({ game: GAME, key: 'betLimits', value: { minBet: '10' } }, audited);
      await admin.setConfig({ game: GAME, key: 'betLimits', value: { minBet: '20' } }, audited);

      const log = await audit.list({ adminId: operator.id, action: 'config.set' });
      expect(log[0]?.before).toEqual({ minBet: '10' });
      expect(log[0]?.after).toEqual({ minBet: '20' });
    });
  });

  describe('visibility rules', () => {
    it('does not show an admin a seed that players cannot see yet', async () => {
      await prisma.bet.deleteMany();
      await prisma.round.deleteMany();
      await prisma.round.create({
        data: {
          mode: 'M1',
          period: '2026111601M9999',
          startsAt: new Date(),
          locksAt: new Date(),
          endsAt: new Date(),
          seedHash: 'hash',
          seed: 'the-secret-seed',
          payouts: {},
          status: 'OPEN',
        },
      });

      const [open] = await admin.rounds({});
      expect(open?.seed).toBeNull();
      expect(open?.result).toBeNull();
    });

    it('shows the cached balance beside the derived one so drift is visible', async () => {
      const player = await createPlayer(prisma, 500n);
      await prisma.user.update({ where: { id: player.id }, data: { balance: 777n } });

      const detail = await admin.userDetail(player.id);
      expect(detail.balance).toBe('777');
      expect(detail.ledgerSum).toBe('500');
      expect(detail.balanceMatchesLedger).toBe(false);
    });
  });
});

import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { authenticator } from 'otplib';
import { AdminAuthService } from '../src/admin/admin-auth.service';
import { AdminService } from '../src/admin/admin.service';
import { AdminTeamService } from '../src/admin/admin-team.service';
import { AdminGuard } from '../src/admin/admin.guard';
import { AuditService } from '../src/admin/audit.service';
import { SetConfigDto } from '../src/admin/dto/admin.dto';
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
  let team: AdminTeamService;
  let jwt: JwtService;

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
    jwt = new JwtService({});
    auth = new AdminAuthService(service, jwt, config, audit);
    team = new AdminTeamService(service, audit, config);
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
    it('moves Rupees through the ledger and records who and why', async () => {
      const operator = await makeAdmin('ops@test.local', true);
      const player = await createPlayer(prisma, 1_000n);

      const result = await admin.adjustRupees(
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

      const log = await audit.list({ entityId: player.id, action: 'user.Rupees.adjust' });
      expect(log[0]?.before).toEqual({ balance: '1000' });
      expect(log[0]?.after).toEqual({ balance: '1250' });
    });

    it('can take Rupees back, but never below zero', async () => {
      const operator = await makeAdmin('clawback@test.local', true);
      const player = await createPlayer(prisma, 100n);

      await expect(
        admin.adjustRupees(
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
        admin.adjustRupees(player.id, { amount: '0', reason: 'does nothing at all' }, context),
      ).rejects.toThrow(/does nothing/);
    });

    it('leaves no audit entry when the adjustment itself fails', async () => {
      const operator = await makeAdmin('rollback@test.local', true);
      const player = await createPlayer(prisma, 10n);

      await admin
        .adjustRupees(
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

  describe('locking out guessers', () => {
    it('locks the account after repeated misses and says how long for', async () => {
      await makeAdmin('guessed@test.local', true);

      // Five wrong codes. The per-IP throttle sits in front of this in production;
      // the lock is what survives the attacker changing address.
      for (let attempt = 0; attempt < 5; attempt += 1) {
        await auth.login('guessed@test.local', 'correct-horse', '000000').catch(() => undefined);
      }

      await expect(
        auth.login('guessed@test.local', 'correct-horse', '000000'),
      ).rejects.toThrow(/Too many failed sign-ins.*15 minutes/);
    });

    it('refuses the right code too while the lock holds', async () => {
      const account = await makeAdmin('locked@test.local', true);
      for (let attempt = 0; attempt < 5; attempt += 1) {
        await auth.login('locked@test.local', 'correct-horse', '000000').catch(() => undefined);
      }

      const valid = authenticator.generate(account.totpSecret as string);
      await expect(auth.login('locked@test.local', 'correct-horse', valid)).rejects.toThrow(
        /Too many failed sign-ins/,
      );
    });

    it('lets the account back in once the lock has passed', async () => {
      const account = await makeAdmin('released@test.local', true);
      await prisma.adminUser.update({
        where: { id: account.id },
        data: { lockedUntil: new Date(Date.now() - 1000), failedAttempts: 0 },
      });

      const valid = authenticator.generate(account.totpSecret as string);
      expect((await auth.login('released@test.local', 'correct-horse', valid)).status).toBe('OK');
    });

    it('does not leak the lock to somebody without the password', async () => {
      await makeAdmin('quiet@test.local', true);
      for (let attempt = 0; attempt < 5; attempt += 1) {
        await auth.login('quiet@test.local', 'correct-horse', '000000').catch(() => undefined);
      }

      const message = await auth
        .login('quiet@test.local', 'wrong-password', '000000')
        .catch((error: Error) => error.message);
      expect(message).toBe('Email, password or code is incorrect');
    });

    it('writes the lock to the audit log', async () => {
      const account = await makeAdmin('audited-lock@test.local', true);
      for (let attempt = 0; attempt < 5; attempt += 1) {
        await auth.login('audited-lock@test.local', 'correct-horse', '000000').catch(() => undefined);
      }

      const locked = await audit.list({ adminId: account.id, action: 'admin.login.locked' });
      expect(locked).toHaveLength(1);
    });

    it('records a wrong password, not only a wrong code', async () => {
      const account = await makeAdmin('sprayed@test.local', true);
      await auth.login('sprayed@test.local', 'not-the-password', undefined).catch(() => undefined);

      const entries = await audit.list({ adminId: account.id, action: 'admin.login.failed' });
      expect(entries).toHaveLength(1);
      expect(entries[0]?.reason).toBe('Incorrect password');
    });
  });

  describe('two-factor codes', () => {
    it('refuses a code that has already been used', async () => {
      const account = await makeAdmin('replay@test.local', true);
      const code = authenticator.generate(account.totpSecret as string);

      expect((await auth.login('replay@test.local', 'correct-horse', code)).status).toBe('OK');

      // Same six digits, still inside their window, and now worthless.
      await expect(auth.login('replay@test.local', 'correct-horse', code)).rejects.toThrow(
        /incorrect/,
      );
    });

    it('counts a replayed code as a failed attempt', async () => {
      const account = await makeAdmin('replay-count@test.local', true);
      const code = authenticator.generate(account.totpSecret as string);
      await auth.login('replay-count@test.local', 'correct-horse', code);
      await auth.login('replay-count@test.local', 'correct-horse', code).catch(() => undefined);

      const after = await prisma.adminUser.findUniqueOrThrow({ where: { id: account.id } });
      expect(after.failedAttempts).toBe(1);
    });
  });

  describe('ending sessions', () => {
    /** The guard, driven directly: it is where a revoked token is turned away. */
    async function guardAccepts(token: string): Promise<boolean> {
      const guard = new AdminGuard(jwt, config, prisma as unknown as PrismaService, {
        getAllAndOverride: () => undefined,
      } as never);
      const request = { headers: { authorization: `Bearer ${token}` } };
      const context = {
        switchToHttp: () => ({ getRequest: () => request }),
        getHandler: () => undefined,
        getClass: () => undefined,
      } as never;
      return guard.canActivate(context).then(
        () => true,
        () => false,
      );
    }

    it('turns away a token issued before the account was signed out', async () => {
      const account = await makeAdmin('revoked@test.local', true);
      const code = authenticator.generate(account.totpSecret as string);
      const signedIn = await auth.login('revoked@test.local', 'correct-horse', code);
      const token = (signedIn as { accessToken: string }).accessToken;

      expect(await guardAccepts(token)).toBe(true);

      // A second in the future, because `iat` has only second resolution and a
      // revocation in the same second as the sign-in would otherwise be a no-op.
      await prisma.adminUser.update({
        where: { id: account.id },
        data: { sessionsValidFrom: new Date(Date.now() + 1000) },
      });

      expect(await guardAccepts(token)).toBe(false);
    });
  });

  describe('the team', () => {
    const owner = { adminId: null as string | null, ip: '127.0.0.1' };

    it('invites an admin and returns a password exactly once', async () => {
      const result = await team.invite(
        { email: 'New.Person@test.local', name: 'New Person', role: 'SUPPORT' },
        owner,
      );

      expect(result.admin.email).toBe('new.person@test.local');
      expect(result.temporaryPassword).toHaveLength(24);
      expect(result.admin.totpConfirmedAt).toBeNull();

      const stored = await prisma.adminUser.findUniqueOrThrow({ where: { id: result.admin.id } });
      expect(stored.passwordHash).not.toContain(result.temporaryPassword);
      expect(await bcrypt.compare(result.temporaryPassword, stored.passwordHash)).toBe(true);
    });

    it('refuses a duplicate email', async () => {
      await team.invite({ email: 'twice@test.local', name: 'Twice', role: 'VIEWER' }, owner);
      await expect(
        team.invite({ email: 'twice@test.local', name: 'Twice', role: 'VIEWER' }, owner),
      ).rejects.toThrow(/already exists/);
    });

    it('will not disable the last active owner', async () => {
      await prisma.adminUser.deleteMany({ where: { role: 'OWNER' } });
      const last = await makeAdmin('last-owner@test.local', true);

      await expect(
        team.setDisabled(last.id, true, 'Tidying up', { adminId: null, ip: '::1' }),
      ).rejects.toThrow(/last active owner/);
    });

    it('will not demote the last active owner either', async () => {
      await prisma.adminUser.deleteMany({ where: { role: 'OWNER' } });
      const last = await makeAdmin('sole-owner@test.local', true);

      await expect(
        team.setRole(last.id, 'VIEWER', 'Tidying up', { adminId: null, ip: '::1' }),
      ).rejects.toThrow(/last active owner/);
    });

    it('allows the demotion once a second owner exists', async () => {
      await prisma.adminUser.deleteMany({ where: { role: 'OWNER' } });
      const first = await makeAdmin('owner-one@test.local', true);
      await makeAdmin('owner-two@test.local', true);

      const updated = await team.setRole(first.id, 'VIEWER', 'Handing over', {
        adminId: null,
        ip: '::1',
      });
      expect(updated.role).toBe('VIEWER');
    });

    it('stops an owner disabling or demoting themselves', async () => {
      await prisma.adminUser.deleteMany({ where: { role: 'OWNER' } });
      const self = await makeAdmin('self@test.local', true);
      await makeAdmin('spare-owner@test.local', true);
      const asSelf = { adminId: self.id, ip: '::1' };

      await expect(team.setDisabled(self.id, true, 'Oops', asSelf)).rejects.toThrow(
        /cannot disable your own account/,
      );
      await expect(team.setRole(self.id, 'VIEWER', 'Oops', asSelf)).rejects.toThrow(
        /cannot change your own role/,
      );
    });

    it('ends the account\'s sessions when its role changes', async () => {
      await prisma.adminUser.deleteMany({ where: { role: 'OWNER' } });
      const target = await makeAdmin('demoted@test.local', true);
      await makeAdmin('other-owner@test.local', true);
      const before = target.sessionsValidFrom;

      await team.setRole(target.id, 'SUPPORT', 'Role change', { adminId: null, ip: '::1' });

      const after = await prisma.adminUser.findUniqueOrThrow({ where: { id: target.id } });
      expect(after.sessionsValidFrom.getTime()).toBeGreaterThan(before.getTime());
    });

    it('clears the second factor so a lost phone can be replaced', async () => {
      const account = await makeAdmin('lost-phone@test.local', true);
      await team.resetTotp(account.id, 'Lost their phone', { adminId: null, ip: '::1' });

      const after = await prisma.adminUser.findUniqueOrThrow({ where: { id: account.id } });
      expect(after.totpSecret).toBeNull();
      expect(after.totpConfirmedAt).toBeNull();
      expect(after.sessionsValidFrom.getTime()).toBeGreaterThan(
        account.sessionsValidFrom.getTime(),
      );

      // And the account is back to enrolling, not signed out for good.
      expect((await auth.login('lost-phone@test.local', 'correct-horse', undefined)).status).toBe(
        'ENROLMENT_REQUIRED',
      );
    });

    it('changes a password only with the current one, and signs the admin out', async () => {
      const account = await makeAdmin('rotating@test.local', true);
      const asSelf = { adminId: account.id, ip: '::1' };

      await expect(
        team.changeOwnPassword(account.id, 'wrong', 'a-much-longer-password', asSelf),
      ).rejects.toThrow(/not your current password/);

      await expect(
        team.changeOwnPassword(account.id, 'correct-horse', 'correct-horse', asSelf),
      ).rejects.toThrow(/must be different/);

      await team.changeOwnPassword(account.id, 'correct-horse', 'a-much-longer-password', asSelf);

      const after = await prisma.adminUser.findUniqueOrThrow({ where: { id: account.id } });
      expect(await bcrypt.compare('a-much-longer-password', after.passwordHash)).toBe(true);
      expect(after.sessionsValidFrom.getTime()).toBeGreaterThan(
        account.sessionsValidFrom.getTime(),
      );
    });

    it('writes every team change to the audit log', async () => {
      const account = await makeAdmin('watched-team@test.local', true);
      await team.revokeSessions(account.id, 'Laptop was stolen', { adminId: null, ip: '::1' });

      const entries = await audit.list({
        entityType: 'AdminUser',
        entityId: account.id,
        action: 'admin.team.sessions.revoked',
      });
      expect(entries).toHaveLength(1);
      expect(entries[0]?.reason).toBe('Laptop was stolen');
    });
  });

  describe('game settings', () => {
    async function errorsFor(value: unknown): Promise<string[]> {
      const dto = plainToInstance(SetConfigDto, { game: 'wheel', key: 'segments', value });
      const problems = await validate(dto);
      return problems.flatMap((problem) => Object.keys(problem.constraints ?? {}));
    }

    it('accepts a list, which is what the invite wheel is', async () => {
      // @IsObject() lived here and refuses arrays, so the one setting that is a list
      // could not be saved through the admin route at all.
      expect(await errorsFor([{ Rupees: 50, weight: 30 }])).toEqual([]);
    });

    it('still accepts an object, which every other setting is', async () => {
      expect(await errorsFor({ colour: 2, violet: 4.5 })).toEqual([]);
    });

    it('refuses something that is neither', async () => {
      expect(await errorsFor('2')).toContain('isJsonValue');
      expect(await errorsFor(7)).toContain('isJsonValue');
      expect(await errorsFor(null)).toContain('isJsonValue');
    });

    it('reads a saved wheel back as a wheel', async () => {
      const segments = [
        { Rupees: 10, weight: 1, label: '10' },
        { Rupees: 20, weight: 1, label: '20' },
      ];
      await admin.setConfig(
        { game: 'wheel', key: 'segments', value: segments, note: 'Test wheel' },
        { adminId: null, ip: '::1' },
      );

      const config = new GameConfigService(prisma as unknown as PrismaService);
      expect(await config.wheelSegments()).toEqual(segments);
    });

    it('falls back to the default rather than running a broken wheel', async () => {
      await admin.setConfig(
        { game: 'wheel', key: 'segments', value: [{ Rupees: -5, weight: 0 }], note: 'Broken' },
        { adminId: null, ip: '::1' },
      );

      const config = new GameConfigService(prisma as unknown as PrismaService);
      const wheel = await config.wheelSegments();
      expect(wheel.length).toBeGreaterThan(1);
      expect(wheel.every((segment) => segment.Rupees >= 0 && segment.weight > 0)).toBe(true);
    });
  });
});

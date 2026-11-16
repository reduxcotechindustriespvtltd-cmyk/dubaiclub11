import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { PrismaClient } from '@prisma/client';
import { AuthService } from '../src/auth/auth.service';
import { EconomyService } from '../src/common/economy.service';
import { LedgerService } from '../src/wallet/ledger.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { cachedBalance, testPrisma } from './helpers/db';

const config = {
  getOrThrow: (key: string) => {
    if (key === 'jwt.accessSecret') return 'test-access-secret';
    throw new Error(`unexpected key ${key}`);
  },
  get: (key: string, fallback?: unknown) => (key === 'bcryptRounds' ? 4 : fallback),
} as unknown as ConfigService;

describe('auth', () => {
  let prisma: PrismaClient;
  let auth: AuthService;
  let counter = 0;

  const newAccount = () => ({
    username: `authtest${Date.now().toString(36)}${counter++}`,
    password: 'supersecret1',
    acceptedTerms: true as const,
    confirmedAge: true as const,
  });

  beforeAll(async () => {
    prisma = testPrisma();
    await prisma.$connect();

    const service = prisma as unknown as PrismaService;
    auth = new AuthService(
      service,
      new JwtService({}),
      config,
      new LedgerService(service),
      new EconomyService(service),
    );
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  describe('registration', () => {
    it('pays the signup bonus through the ledger', async () => {
      const { user } = await auth.register(newAccount());
      expect(await cachedBalance(prisma, user.id)).toBe(1_000n);
      expect(
        await prisma.ledgerEntry.count({ where: { userId: user.id, type: 'SIGNUP_BONUS' } }),
      ).toBe(1);
    });

    it('refuses without the age and terms confirmation', async () => {
      await expect(
        auth.register({ ...newAccount(), confirmedAge: false as never }),
      ).rejects.toThrow(/18 or older/);
    });

    it('refuses a duplicate username', async () => {
      const account = newAccount();
      await auth.register(account);
      await expect(auth.register(account)).rejects.toThrow(/username is taken/);
    });

    it('pays both sides of a referral', async () => {
      const { user: referrer } = await auth.register(newAccount());
      const { user: invited } = await auth.register({
        ...newAccount(),
        referralCode: referrer.referralCode,
      });

      expect(await cachedBalance(prisma, invited.id)).toBe(1_250n);
      expect(await cachedBalance(prisma, referrer.id)).toBe(1_500n);
      expect(invited.referredById).toBe(referrer.id);
    });

    it('ignores an unknown referral code rather than failing the signup', async () => {
      const { user } = await auth.register({ ...newAccount(), referralCode: 'NOTACODE' });
      expect(user.referredById).toBeNull();
      expect(await cachedBalance(prisma, user.id)).toBe(1_000n);
    });
  });

  describe('sign-in', () => {
    it('gives the same message for a wrong password and an unknown user', async () => {
      const account = newAccount();
      await auth.register(account);

      const wrongPassword = await auth
        .login({ username: account.username, password: 'nope' })
        .catch((error: Error) => error.message);
      const unknownUser = await auth
        .login({ username: 'nobody-at-all', password: 'nope' })
        .catch((error: Error) => error.message);

      expect(wrongPassword).toBe(unknownUser);
    });

    it('refuses a blocked account', async () => {
      const account = newAccount();
      const { user } = await auth.register(account);
      await prisma.user.update({ where: { id: user.id }, data: { status: 'BLOCKED' } });

      await expect(auth.login(account)).rejects.toThrow(/blocked/);
    });
  });

  describe('refresh token rotation', () => {
    it('rotates the token on every exchange', async () => {
      const { tokens } = await auth.register(newAccount());
      const next = await auth.refresh(tokens.refreshToken);

      expect(next.tokens.refreshToken).not.toBe(tokens.refreshToken);

      const original = await prisma.refreshToken.findUniqueOrThrow({
        where: { tokenHash: AuthService.hashToken(tokens.refreshToken) },
      });
      expect(original.revokedAt).not.toBeNull();
      expect(original.replacedById).toBe(AuthService.hashToken(next.tokens.refreshToken));
    });

    it('still accepts a token that was rotated moments ago', async () => {
      // Two tabs, or a reload followed straight by a navigation, both present the same
      // cookie before either has stored the replacement.
      const { tokens } = await auth.register(newAccount());

      const first = await auth.refresh(tokens.refreshToken);
      const second = await auth.refresh(tokens.refreshToken);

      expect(first.user.id).toBe(second.user.id);
      expect(second.tokens.refreshToken).not.toBe(first.tokens.refreshToken);
    });

    it('treats a late re-presentation as reuse and ends every session', async () => {
      const { user, tokens } = await auth.register(newAccount());
      await auth.refresh(tokens.refreshToken);

      // Push the rotation outside the grace window.
      await prisma.refreshToken.update({
        where: { tokenHash: AuthService.hashToken(tokens.refreshToken) },
        data: { revokedAt: new Date(Date.now() - AuthService.ROTATION_GRACE_MS - 1_000) },
      });

      await expect(auth.refresh(tokens.refreshToken)).rejects.toThrow(/Session expired/);

      const live = await prisma.refreshToken.count({
        where: { userId: user.id, revokedAt: null },
      });
      expect(live).toBe(0);
    });

    it('refuses an expired token', async () => {
      const { tokens } = await auth.register(newAccount());
      await prisma.refreshToken.update({
        where: { tokenHash: AuthService.hashToken(tokens.refreshToken) },
        data: { expiresAt: new Date(Date.now() - 1_000) },
      });

      await expect(auth.refresh(tokens.refreshToken)).rejects.toThrow(/Session expired/);
    });

    it('refuses a token that was never issued', async () => {
      await expect(auth.refresh('not-a-real-token')).rejects.toThrow(/Session expired/);
    });

    it('signs every other device out when the password changes', async () => {
      const account = newAccount();
      const { user, tokens } = await auth.register(account);

      await auth.changePassword(user.id, {
        currentPassword: account.password,
        newPassword: 'anothersecret1',
      });

      await expect(auth.refresh(tokens.refreshToken)).rejects.toThrow(/Session expired/);
      await expect(auth.login(account)).rejects.toThrow();
      await expect(
        auth.login({ username: account.username, password: 'anothersecret1' }),
      ).resolves.toBeDefined();
    });

    it('revokes the presented token on logout', async () => {
      const { tokens } = await auth.register(newAccount());
      await auth.logout(tokens.refreshToken);

      const record = await prisma.refreshToken.findUniqueOrThrow({
        where: { tokenHash: AuthService.hashToken(tokens.refreshToken) },
      });
      expect(record.revokedAt).not.toBeNull();
    });
  });
});

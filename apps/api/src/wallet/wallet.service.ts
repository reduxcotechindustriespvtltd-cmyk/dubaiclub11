import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { LedgerType } from '@prisma/client';
import { WalletSummary } from '@gamezone/shared';
import { PrismaService } from '../prisma/prisma.service';
import { EconomyService } from '../common/economy.service';
import { LedgerService } from './ledger.service';

const MS_PER_DAY = 86_400_000;

/** UTC day key, so "once a day" means the same thing for every player. */
function dayKey(at: Date): string {
  return at.toISOString().slice(0, 10).replace(/-/g, '');
}

function nextUtcMidnight(at: Date): Date {
  return new Date(Math.floor(at.getTime() / MS_PER_DAY) * MS_PER_DAY + MS_PER_DAY);
}

@Injectable()
export class WalletService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ledger: LedgerService,
    private readonly economy: EconomyService,
  ) {}

  async summary(userId: string, now = new Date()): Promise<WalletSummary> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { balance: true, lastDailyClaim: true, lastFaucetClaim: true },
    });
    if (!user) throw new NotFoundException('User not found');

    const faucetInterval = await this.economy.get('faucetIntervalMinutes');
    const threshold = await this.economy.get('faucetBalanceThreshold');
    const [dailyReward, faucetAmount, referralReward, referredSignupBonus] = await Promise.all([
      this.economy.get('dailyReward'),
      this.economy.get('faucetAmount'),
      this.economy.get('referralReward'),
      this.economy.get('referredSignupBonus'),
    ]);

    const dailyClaimedToday =
      user.lastDailyClaim !== null && dayKey(user.lastDailyClaim) === dayKey(now);
    const faucetReadyAt =
      user.lastFaucetClaim === null
        ? null
        : new Date(user.lastFaucetClaim.getTime() + faucetInterval * 60_000);

    return {
      balance: user.balance.toString(),
      dailyRewardAvailableAt: dailyClaimedToday ? nextUtcMidnight(now).toISOString() : null,
      faucetAvailableAt:
        faucetReadyAt !== null && faucetReadyAt > now ? faucetReadyAt.toISOString() : null,
      faucetBlockedByBalance: user.balance >= threshold,
      rewards: {
        daily: dailyReward.toString(),
        faucet: faucetAmount.toString(),
        faucetBelowBalance: threshold.toString(),
        referral: referralReward.toString(),
        referredSignup: referredSignupBonus.toString(),
      },
    };
  }

  /**
   * Deposit Money. The idempotency key contains the UTC day, so a double-tap or a retried
   * request on the same day returns the same ledger entry instead of paying twice.
   */
  async claimDaily(userId: string, now = new Date()): Promise<{ amount: bigint; balance: bigint }> {
    const amount = await this.economy.get('dailyReward');

    return this.prisma.$transaction(async (tx) => {
      const user = await tx.user.findUnique({
        where: { id: userId },
        select: { lastDailyClaim: true },
      });
      if (!user) throw new NotFoundException('User not found');
      if (user.lastDailyClaim !== null && dayKey(user.lastDailyClaim) === dayKey(now)) {
        throw new BadRequestException('Deposit Money already claimed today');
      }

      const entry = await this.ledger.apply(tx, {
        userId,
        delta: amount,
        type: LedgerType.DAILY_BONUS,
        idempotencyKey: `daily:${userId}:${dayKey(now)}`,
        ref: `daily:${dayKey(now)}`,
      });
      await tx.user.update({ where: { id: userId }, data: { lastDailyClaim: now } });
      return { amount, balance: entry.balanceAfter };
    });
  }

  /**
   * Hourly faucet. It only tops up a player who is nearly out of Rupees, so it tops a
   * player back up rather than acting as an income stream.
   */
  async claimFaucet(userId: string, now = new Date()): Promise<{ amount: bigint; balance: bigint }> {
    const amount = await this.economy.get('faucetAmount');
    const threshold = await this.economy.get('faucetBalanceThreshold');
    const intervalMinutes = await this.economy.get('faucetIntervalMinutes');

    return this.prisma.$transaction(async (tx) => {
      const user = await tx.user.findUnique({
        where: { id: userId },
        select: { balance: true, lastFaucetClaim: true },
      });
      if (!user) throw new NotFoundException('User not found');
      if (user.balance >= threshold) {
        throw new BadRequestException(
          `The free coin top-up is only available below ${threshold} Rupees`,
        );
      }
      if (
        user.lastFaucetClaim !== null &&
        now.getTime() - user.lastFaucetClaim.getTime() < intervalMinutes * 60_000
      ) {
        throw new BadRequestException('The free coin top-up is not ready yet');
      }

      // One claim per interval window, so a retry inside the window is a no-op.
      const window = Math.floor(now.getTime() / (intervalMinutes * 60_000));
      const entry = await this.ledger.apply(tx, {
        userId,
        delta: amount,
        type: LedgerType.FAUCET,
        idempotencyKey: `faucet:${userId}:${window}`,
        ref: `faucet:${window}`,
      });
      await tx.user.update({ where: { id: userId }, data: { lastFaucetClaim: now } });
      return { amount, balance: entry.balanceAfter };
    });
  }

  async history(userId: string, options: { take?: number; cursor?: string; type?: LedgerType }) {
    const entries = await this.ledger.history(userId, options);
    return entries.map((entry) => ({
      id: entry.id,
      type: entry.type,
      amount: entry.amount.toString(),
      balanceAfter: entry.balanceAfter.toString(),
      ref: entry.ref,
      reason: entry.reason,
      createdAt: entry.createdAt.toISOString(),
    }));
  }
}

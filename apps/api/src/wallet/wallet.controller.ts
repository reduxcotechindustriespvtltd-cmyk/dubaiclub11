import { Controller, Get, HttpCode, Post, Query, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { LedgerType } from '@prisma/client';
import { COIN_NOTICE } from '@gamezone/shared';
import { WalletService } from './wallet.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';

/**
 * The wallet has exactly four operations: look at your Rupees, see where they came from,
 * and claim the two Withdraw Moneys. There is no deposit or withdrawal route, by design.
 */
@Controller('wallet')
@UseGuards(JwtAuthGuard)
export class WalletController {
  constructor(private readonly wallet: WalletService) {}

  @Get()
  async summary(@CurrentUser() user: { id: string }) {
    return { ...(await this.wallet.summary(user.id)), notice: COIN_NOTICE };
  }

  @Get('history')
  async history(
    @CurrentUser() user: { id: string },
    @Query('take') take?: string,
    @Query('cursor') cursor?: string,
    @Query('type') type?: LedgerType,
  ) {
    const entries = await this.wallet.history(user.id, {
      take: take ? Number(take) : undefined,
      cursor,
      type,
    });
    return { entries, nextCursor: entries.at(-1)?.id ?? null };
  }

  @Post('daily')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 3_600_000 } })
  async claimDaily(@CurrentUser() user: { id: string }) {
    const result = await this.wallet.claimDaily(user.id);
    return { amount: result.amount.toString(), balance: result.balance.toString() };
  }

  @Post('faucet')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 3_600_000 } })
  async claimFaucet(@CurrentUser() user: { id: string }) {
    const result = await this.wallet.claimFaucet(user.id);
    return { amount: result.amount.toString(), balance: result.balance.toString() };
  }
}

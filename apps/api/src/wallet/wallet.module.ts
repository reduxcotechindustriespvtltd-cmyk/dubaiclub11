import { Module } from '@nestjs/common';
import { LedgerService } from './ledger.service';
import { WalletService } from './wallet.service';
import { WalletController } from './wallet.controller';
import { LedgerCron } from './ledger.cron';

@Module({
  controllers: [WalletController],
  providers: [LedgerService, WalletService, LedgerCron],
  exports: [LedgerService, WalletService],
})
export class WalletModule {}

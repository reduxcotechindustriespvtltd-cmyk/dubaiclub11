import { Module } from '@nestjs/common';
import { AdminDepositsController, DepositsController } from './deposits.controller';
import { DepositsService } from './deposits.service';
import { AuditService } from '../admin/audit.service';
import { AdminGuard } from '../admin/admin.guard';
import { WalletModule } from '../wallet/wallet.module';

/**
 * Deposits: the player's claim, and the operator's review of it.
 *
 * Both controllers live together because they are two halves of one flow, and keeping
 * them in one place makes it hard to add a crediting path to the player half by accident.
 */
@Module({
  imports: [WalletModule],
  controllers: [DepositsController, AdminDepositsController],
  providers: [DepositsService, AuditService, AdminGuard],
  exports: [DepositsService],
})
export class DepositsModule {}

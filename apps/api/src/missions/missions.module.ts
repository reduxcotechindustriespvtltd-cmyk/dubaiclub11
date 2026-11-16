import { Module } from '@nestjs/common';
import { MissionsController } from './missions.controller';
import { MissionsService } from './missions.service';
import { ReferralsService } from './referrals.service';
import { WalletModule } from '../wallet/wallet.module';

@Module({
  imports: [WalletModule],
  controllers: [MissionsController],
  providers: [MissionsService, ReferralsService],
  exports: [MissionsService, ReferralsService],
})
export class MissionsModule {}

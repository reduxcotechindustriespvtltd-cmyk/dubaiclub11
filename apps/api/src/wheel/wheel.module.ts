import { Module } from '@nestjs/common';
import { WheelController } from './wheel.controller';
import { WheelService } from './wheel.service';
import { WalletModule } from '../wallet/wallet.module';
import { SeedPairService } from '../games/originals/seed-pair.service';
import { GameConfigService } from '../games/game-config.service';

@Module({
  imports: [WalletModule],
  controllers: [WheelController],
  providers: [WheelService, SeedPairService, GameConfigService],
  exports: [WheelService],
})
export class WheelModule {}

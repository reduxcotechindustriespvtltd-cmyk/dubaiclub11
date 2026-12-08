import { GameModeService } from '../game-mode.service';
import { Module } from '@nestjs/common';
import { OriginalsController } from './originals.controller';
import { OriginalsService } from './originals.service';
import { SeedPairService } from './seed-pair.service';
import { GameConfigService } from '../game-config.service';
import { WalletModule } from '../../wallet/wallet.module';

@Module({
  imports: [WalletModule],
  controllers: [OriginalsController],
  providers: [OriginalsService, SeedPairService, GameConfigService, GameModeService],
  exports: [OriginalsService, SeedPairService],
})
export class OriginalsModule {}

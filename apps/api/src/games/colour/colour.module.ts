import { Module } from '@nestjs/common';
import { ColourController } from './colour.controller';
import { ColourService } from './colour.service';
import { ColourScheduler } from './colour.scheduler';
import { ColourGateway } from './colour.gateway';
import { GameConfigService } from '../game-config.service';
import { WalletModule } from '../../wallet/wallet.module';

@Module({
  imports: [WalletModule],
  controllers: [ColourController],
  providers: [ColourService, ColourScheduler, ColourGateway, GameConfigService],
  exports: [ColourService, GameConfigService],
})
export class ColourModule {}

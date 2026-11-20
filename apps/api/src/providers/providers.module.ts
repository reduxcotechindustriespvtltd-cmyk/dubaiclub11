import { Module } from '@nestjs/common';
import { ProvidersController } from './providers.controller';
import { ProvidersService } from './providers.service';
import { WalletModule } from '../wallet/wallet.module';
import { GameConfigService } from '../games/game-config.service';

@Module({
  imports: [WalletModule],
  controllers: [ProvidersController],
  providers: [ProvidersService, GameConfigService],
  exports: [ProvidersService],
})
export class ProvidersModule {}

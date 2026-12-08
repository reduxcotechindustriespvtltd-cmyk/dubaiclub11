import { Module } from '@nestjs/common';
import { CrashController } from './crash.controller';
import { GameModeService } from '../game-mode.service';
import { CrashService } from './crash.service';
import { CrashChainService } from './crash-chain.service';
import { CrashScheduler } from './crash.scheduler';
import { CrashGateway } from './crash.gateway';
import { GameConfigService } from '../game-config.service';
import { WalletModule } from '../../wallet/wallet.module';

@Module({
  imports: [WalletModule],
  controllers: [CrashController],
  providers: [
    CrashService,
    CrashChainService,
    CrashScheduler,
    CrashGateway,
    GameConfigService,
    GameModeService,
  ],
  exports: [CrashService, CrashChainService],
})
export class CrashModule {}

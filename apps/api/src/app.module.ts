import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { JwtModule } from '@nestjs/jwt';
import { ThrottlerModule } from '@nestjs/throttler';
import { AppThrottlerGuard } from './common/guards/throttle.guard';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import configuration from './config/configuration';
import { PrismaModule } from './prisma/prisma.module';
import { EconomyModule } from './common/economy.module';
import { WalletModule } from './wallet/wallet.module';
import { AuthModule } from './auth/auth.module';
import { ColourModule } from './games/colour/colour.module';
import { ContentModule } from './content/content.module';
import { ProvidersModule } from './providers/providers.module';
import { UploadsModule } from './uploads/uploads.module';
import { WheelModule } from './wheel/wheel.module';
import { CrashModule } from './games/crash/crash.module';
import { OriginalsModule } from './games/originals/originals.module';
import { MissionsModule } from './missions/missions.module';
import { LeaderboardModule } from './leaderboard/leaderboard.module';
import { UsersModule } from './users/users.module';
import { NotificationsModule } from './notifications/notifications.module';
import { AdminModule } from './admin/admin.module';
import { HealthController } from './health.controller';
import { LedgerExceptionFilter } from './common/filters/ledger-exception.filter';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, load: [configuration], cache: true }),
    ScheduleModule.forRoot(),
    // Global: every controller guarded by JwtAuthGuard needs JwtService, not just auth.
    JwtModule.register({ global: true }),
    ThrottlerModule.forRoot([{ name: 'default', ttl: 60_000, limit: 120 }]),
    PrismaModule,
    EconomyModule,
    WalletModule,
    AuthModule,
    ColourModule,
    ContentModule,
    ProvidersModule,
    UploadsModule,
    WheelModule,
    CrashModule,
    OriginalsModule,
    MissionsModule,
    LeaderboardModule,
    UsersModule,
    NotificationsModule,
    AdminModule,
  ],
  controllers: [HealthController],
  providers: [
    { provide: APP_GUARD, useClass: AppThrottlerGuard },
    { provide: APP_FILTER, useClass: LedgerExceptionFilter },
  ],
})
export class AppModule {}

import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { JwtModule } from '@nestjs/jwt';
import { ThrottlerModule } from '@nestjs/throttler';
import { AppThrottlerGuard } from './common/guards/throttle.guard';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import configuration from './config/configuration';
import { PrismaModule } from './prisma/prisma.module';
import { RedisModule } from './common/redis/redis.module';
import { RedisThrottlerStorage } from './common/redis/throttler-storage';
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
import { DepositsModule } from './deposits/deposits.module';
import { AdminModule } from './admin/admin.module';
import { HealthController } from './health.controller';
import { LedgerExceptionFilter } from './common/filters/ledger-exception.filter';
import { CacheHeaderInterceptor } from './common/cache-header.interceptor';
import { AdminCacheInterceptor } from './common/admin-cache.interceptor';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, load: [configuration], cache: true }),
    ScheduleModule.forRoot(),
    // Global: every controller guarded by JwtAuthGuard needs JwtService, not just auth.
    JwtModule.register({ global: true }),
    // Limits are counted in Valkey, so they hold across every replica rather than
    // once per process. See RedisThrottlerStorage.
    ThrottlerModule.forRootAsync({
      imports: [RedisModule],
      inject: [RedisThrottlerStorage],
      useFactory: (storage: RedisThrottlerStorage) => ({
        throttlers: [{ name: 'default', ttl: 60_000, limit: 120 }],
        storage,
      }),
    }),
    RedisModule,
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
    DepositsModule,
  ],
  controllers: [HealthController],
  providers: [
    { provide: APP_GUARD, useClass: AppThrottlerGuard },
    { provide: APP_INTERCEPTOR, useClass: CacheHeaderInterceptor },
    { provide: APP_INTERCEPTOR, useClass: AdminCacheInterceptor },
    { provide: APP_FILTER, useClass: LedgerExceptionFilter },
  ],
})
export class AppModule {}

import { Global, Module } from '@nestjs/common';
import { CacheService } from './cache.service';
import { RedisService } from './redis.service';
import { RedisThrottlerStorage } from './throttler-storage';

/**
 * Global, because the cache is wanted in several services and the throttler storage has
 * to be resolvable before any controller is.
 */
@Global()
@Module({
  providers: [RedisService, CacheService, RedisThrottlerStorage],
  exports: [RedisService, CacheService, RedisThrottlerStorage],
})
export class RedisModule {}

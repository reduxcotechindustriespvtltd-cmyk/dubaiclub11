import { Injectable, Logger } from '@nestjs/common';
import { ThrottlerStorageService } from '@nestjs/throttler';
import type { ThrottlerStorage } from '@nestjs/throttler';
import type { ThrottlerStorageRecord } from '@nestjs/throttler/dist/throttler-storage-record.interface';
import { RedisService } from './redis.service';

/**
 * Rate limiting that counts across every instance.
 *
 * The default storage is a map inside one process. Behind a load balancer that quietly
 * multiplies every limit by the number of replicas — ten instances turn "five sign-in
 * attempts a minute" into fifty — which is exactly the limit that matters most.
 *
 * Counting in Valkey instead keeps one number per key however many instances there are.
 * The whole decision is one Lua script so the count, its expiry and the block are a
 * single atomic round trip rather than three racing ones.
 *
 * If Valkey is unreachable the limiter falls back to the in-process map: a limit per
 * instance is weaker than a shared one, and far better than no limit at all.
 */
const SCRIPT = `
local hitsKey = KEYS[1]
local blockKey = KEYS[2]
local ttl = tonumber(ARGV[1])
local limit = tonumber(ARGV[2])
local blockDuration = tonumber(ARGV[3])

local blockTtl = redis.call('PTTL', blockKey)
if blockTtl > 0 then
  local hits = tonumber(redis.call('GET', hitsKey)) or (limit + 1)
  local hitsTtl = redis.call('PTTL', hitsKey)
  if hitsTtl < 0 then hitsTtl = ttl end
  return {hits, hitsTtl, 1, blockTtl}
end

local hits = redis.call('INCR', hitsKey)
if hits == 1 then redis.call('PEXPIRE', hitsKey, ttl) end
local hitsTtl = redis.call('PTTL', hitsKey)
if hitsTtl < 0 then
  redis.call('PEXPIRE', hitsKey, ttl)
  hitsTtl = ttl
end

if blockDuration > 0 and hits > limit then
  redis.call('SET', blockKey, 1, 'PX', blockDuration)
  return {hits, hitsTtl, 1, blockDuration}
end

return {hits, hitsTtl, 0, 0}
`;

@Injectable()
export class RedisThrottlerStorage implements ThrottlerStorage {
  private readonly log = new Logger(RedisThrottlerStorage.name);
  private readonly fallback = new ThrottlerStorageService();
  private warnedAt = 0;

  constructor(private readonly redis: RedisService) {}

  async increment(
    key: string,
    ttl: number,
    limit: number,
    blockDuration: number,
    throttlerName: string,
  ): Promise<ThrottlerStorageRecord> {
    if (!this.redis.ready) {
      return this.fallback.increment(key, ttl, limit, blockDuration, throttlerName);
    }

    const hitsKey = `throttle:${throttlerName}:${key}`;

    try {
      const [hits, hitsTtl, blocked, blockTtl] = (await this.redis.client.eval(
        SCRIPT,
        2,
        hitsKey,
        `${hitsKey}:blocked`,
        ttl,
        limit,
        blockDuration,
      )) as [number, number, number, number];

      return {
        totalHits: hits,
        // The framework reports seconds; the script works in milliseconds.
        timeToExpire: Math.ceil(hitsTtl / 1000),
        isBlocked: blocked === 1,
        timeToBlockExpire: Math.ceil(blockTtl / 1000),
      };
    } catch (cause) {
      this.warn(cause as Error);
      return this.fallback.increment(key, ttl, limit, blockDuration, throttlerName);
    }
  }

  private warn(error: Error): void {
    const now = Date.now();
    if (now - this.warnedAt < 60_000) return;
    this.warnedAt = now;
    this.log.warn(`Rate limiting fell back to this instance only: ${error.message}`);
  }
}

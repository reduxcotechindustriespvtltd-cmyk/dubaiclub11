import { Injectable, Logger } from '@nestjs/common';
import { RedisService } from './redis.service';

/**
 * A read-through cache for the handful of answers every visitor asks for.
 *
 * The lobby catalogue, the leaderboard and the rules screens are identical for everybody
 * and are expensive to build — the catalogue alone unions three bet tables, and the
 * leaderboard groups a day of ledger entries. Served from a query each time, a hundred
 * thousand players would be a hundred thousand of those per TTL window; served from here
 * they are one.
 *
 * Two things make it safe to lean on:
 *
 * - **It degrades.** Any Redis failure falls through to the loader, so the worst case is
 *   the performance we had before, not an error.
 * - **It does not stampede.** When a key expires, the first caller loads it and every
 *   other caller in that instant waits on the same promise instead of starting its own
 *   copy of the same query.
 */
@Injectable()
export class CacheService {
  private readonly log = new Logger(CacheService.name);
  private readonly inFlight = new Map<string, Promise<unknown>>();

  constructor(private readonly redis: RedisService) {}

  async wrap<T>(key: string, ttlSeconds: number, load: () => Promise<T>): Promise<T> {
    const hit = await this.get<T>(key);
    if (hit !== undefined) return hit;

    const existing = this.inFlight.get(key) as Promise<T> | undefined;
    if (existing) return existing;

    const pending = load()
      .then(async (value) => {
        await this.set(key, value, ttlSeconds);
        return value;
      })
      .finally(() => this.inFlight.delete(key));

    this.inFlight.set(key, pending);
    return pending;
  }

  async get<T>(key: string): Promise<T | undefined> {
    if (!this.redis.ready) return undefined;
    try {
      const raw = await this.redis.client.get(key);
      return raw === null ? undefined : (JSON.parse(raw) as T);
    } catch {
      return undefined;
    }
  }

  async set(key: string, value: unknown, ttlSeconds: number): Promise<void> {
    if (!this.redis.ready) return;
    try {
      await this.redis.client.set(key, JSON.stringify(value), 'EX', ttlSeconds);
    } catch {
      // A cache that cannot be written is still a working site.
    }
  }

  /**
   * Everything the public reads, dropped at once.
   *
   * Called after any admin write. Enumerating which key a particular edit affects would
   * be a list to keep in step with every new endpoint, and getting it wrong means an
   * operator disables a game and watches it stay on the board. These are a handful of
   * keys that cost one query each to rebuild.
   */
  async invalidatePublic(): Promise<void> {
    await Promise.all(
      ['catalogue', 'content:', 'originals:rules', 'leaderboard:'].map((prefix) =>
        this.invalidate(prefix),
      ),
    );
  }

  /** Drops keys by prefix, for when an admin edit must be visible immediately. */
  async invalidate(prefix: string): Promise<void> {
    if (!this.redis.ready) return;
    try {
      const stream = this.redis.client.scanStream({ match: `${prefix}*`, count: 200 });
      for await (const keys of stream as AsyncIterable<string[]>) {
        if (keys.length > 0) await this.redis.client.del(...keys);
      }
    } catch (cause) {
      this.log.warn(`Could not clear ${prefix}*: ${(cause as Error).message}`);
    }
  }
}

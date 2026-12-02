import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis, { type RedisOptions } from 'ioredis';

/**
 * Connections to Valkey.
 *
 * Two shapes, because the two uses want opposite behaviour when the server is briefly
 * unreachable:
 *
 * - `cache` fails fast. A request that cannot reach the cache should go to Postgres and
 *   answer, not queue a command and hold a socket open. Queuing here is how one slow
 *   dependency turns into every worker being blocked at once.
 * - `stream` queues and retries forever. The socket adapter's pub/sub is how replicas
 *   hear about each other's rooms; dropping those commands would silently split the
 *   broadcast across instances, which is worse than waiting.
 *
 * Nothing here throws on a connection failure. The cache degrades to the database, and
 * errors are logged at most once a minute so an outage cannot fill the disk with them.
 */
export type RedisRole = 'cache' | 'stream';

@Injectable()
export class RedisService implements OnModuleDestroy {
  private readonly log = new Logger(RedisService.name);
  private readonly clients: Redis[] = [];
  private readonly lastLoggedAt = new Map<string, number>();
  readonly client: Redis;

  constructor(private readonly config: ConfigService) {
    this.client = this.connect('cache');
  }

  /** True while the cache connection is usable; callers fall back to their source when not. */
  get ready(): boolean {
    return this.client.status === 'ready';
  }

  connect(role: RedisRole, name: string = role): Redis {
    const url = this.config.get<string>('redisUrl') ?? 'redis://localhost:6379';
    const shared: RedisOptions = {
      connectTimeout: 3_000,
      keepAlive: 10_000,
      retryStrategy: (attempt) => Math.min(attempt * 200, 5_000),
      connectionName: `gamezone-${name}`,
    };
    const options: RedisOptions =
      role === 'cache'
        ? { ...shared, maxRetriesPerRequest: 1, enableOfflineQueue: false }
        : { ...shared, maxRetriesPerRequest: null, enableOfflineQueue: true };

    const client = new Redis(url, options);
    // Without a listener, ioredis emits an unhandled 'error' and takes the process down.
    client.on('error', (error: Error) => this.throttledLog(name, error));
    client.on('ready', () => this.log.log(`Redis (${name}) connected`));
    this.clients.push(client);
    return client;
  }

  private throttledLog(name: string, error: Error): void {
    const now = Date.now();
    const last = this.lastLoggedAt.get(name) ?? 0;
    if (now - last < 60_000) return;
    this.lastLoggedAt.set(name, now);
    this.log.warn(`Redis (${name}) unavailable: ${error.message}`);
  }

  async onModuleDestroy(): Promise<void> {
    await Promise.all(
      this.clients.map((client) => client.quit().catch(() => client.disconnect())),
    );
  }
}

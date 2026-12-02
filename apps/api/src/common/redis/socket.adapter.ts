import { Logger, type INestApplicationContext } from '@nestjs/common';
import { IoAdapter } from '@nestjs/platform-socket.io';
import { createAdapter } from '@socket.io/redis-adapter';
import type { ServerOptions } from 'socket.io';
import { RedisService } from './redis.service';

/**
 * Socket.IO across more than one process.
 *
 * Every round open, lock and result is broadcast to a room. Without this adapter a
 * broadcast only reaches the sockets attached to the instance that sent it: with two
 * replicas half the players would never see a result arrive, and the bug would look like
 * "the clock sometimes freezes" rather than anything to do with scaling. The adapter
 * publishes each broadcast over Valkey so every instance delivers it to its own sockets.
 *
 * The tuning below matters once connections are counted in tens of thousands:
 *
 * - compression off — it is CPU and a buffer per socket, for payloads of a few hundred
 *   bytes that are already small.
 * - a small message cap — nothing a client sends us is larger than a short JSON object,
 *   so there is no reason to let one hold a megabyte of memory.
 * - both transports kept — websocket first, long-polling for the networks that block it.
 *   Polling spreads one session over several requests, so the load balancer in front of
 *   this must pin a session to an instance (see the Caddyfile's cookie policy).
 */
export class RedisIoAdapter extends IoAdapter {
  private readonly log = new Logger(RedisIoAdapter.name);
  private adapter?: ReturnType<typeof createAdapter>;

  constructor(private readonly app: INestApplicationContext) {
    super(app);
  }

  /** Opens the pub/sub pair. Called before the server starts listening. */
  connect(): void {
    const redis = this.app.get(RedisService);
    const publisher = redis.connect('stream', 'socket-pub');
    const subscriber = redis.connect('stream', 'socket-sub');
    this.adapter = createAdapter(publisher, subscriber);
    this.log.log('Socket.IO broadcasts shared through Valkey');
  }

  override createIOServer(port: number, options?: ServerOptions): unknown {
    const server = super.createIOServer(port, {
      ...options,
      perMessageDeflate: false,
      maxHttpBufferSize: 100_000,
      pingInterval: 25_000,
      pingTimeout: 20_000,
      transports: ['websocket', 'polling'],
    }) as { adapter: (factory: unknown) => void };

    if (this.adapter) server.adapter(this.adapter);
    return server;
  }
}

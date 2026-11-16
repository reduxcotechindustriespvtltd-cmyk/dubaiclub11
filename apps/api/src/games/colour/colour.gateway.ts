import { Logger } from '@nestjs/common';
import {
  OnGatewayConnection,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { ColourMode } from '@prisma/client';
import { SOCKET_EVENTS } from '@gamezone/shared';
import { Server, Socket } from 'socket.io';
import { MODE_TO_SLUG } from './colour.types';
import type { SettlementSummary } from './colour.service';

/**
 * Pushes the round clock to players. One room per mode, so a client watching the 1-minute
 * game is not woken up by the 30-second one.
 *
 * Nothing here is authoritative: the socket stream is a view of state the database
 * already holds, and every bet still goes through the REST endpoint and its checks.
 */
@WebSocketGateway({ namespace: '/colour', cors: { origin: true, credentials: true } })
export class ColourGateway implements OnGatewayConnection {
  private readonly logger = new Logger(ColourGateway.name);

  @WebSocketServer()
  server!: Server;

  handleConnection(client: Socket): void {
    this.logger.debug(`Client ${client.id} connected`);
  }

  @SubscribeMessage('subscribe')
  subscribe(client: Socket, payload: { mode?: string }): { subscribed: string | null } {
    const mode = payload?.mode;
    if (!mode || !Object.values(MODE_TO_SLUG).includes(mode as never)) {
      return { subscribed: null };
    }
    void client.join(`mode:${mode}`);
    return { subscribed: mode };
  }

  emitOpen(mode: ColourMode, round: unknown): void {
    this.server?.to(`mode:${MODE_TO_SLUG[mode]}`).emit(SOCKET_EVENTS.roundOpen, round);
  }

  emitLock(mode: ColourMode, period: string): void {
    this.server?.to(`mode:${MODE_TO_SLUG[mode]}`).emit(SOCKET_EVENTS.roundLock, { period });
  }

  /** The reveal: the seed becomes public here at the same moment for every player. */
  emitResult(summary: SettlementSummary): void {
    this.server?.to(`mode:${MODE_TO_SLUG[summary.mode]}`).emit(SOCKET_EVENTS.roundResult, {
      period: summary.period,
      result: summary.digit,
      seed: summary.seed,
      winners: summary.winners,
      totalPaid: summary.totalPaid.toString(),
    });
  }
}

import { Logger } from '@nestjs/common';
import { WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import { SOCKET_EVENTS } from '@gamezone/shared';
import { Server } from 'socket.io';
import type { CrashSettlement } from './crash.service';

/**
 * Crash is broadcast, not streamed.
 *
 * The server sends the round's start timestamp once and the client draws the curve from
 * the same growth function the server uses. Pushing a multiplier 10 times a second to a
 * thousand sockets would be a lot of traffic to tell them something they can already
 * compute — and the server still decides every cash-out by its own clock, so nothing
 * about fairness depends on the client's copy of the curve.
 */
@WebSocketGateway({ namespace: '/crash', cors: { origin: true, credentials: true } })
export class CrashGateway {
  private readonly logger = new Logger(CrashGateway.name);

  @WebSocketServer()
  server!: Server;

  emitBetting(round: unknown): void {
    this.server?.emit(SOCKET_EVENTS.crashBetting, round);
  }

  emitStart(period: string, startedAt: string): void {
    this.server?.emit(SOCKET_EVENTS.crashStart, { period, startedAt });
  }

  emitCashOut(period: string, username: string, multiplier: number, payout: string): void {
    this.server?.emit('crash:cashout', { period, username, multiplier, payout });
  }

  emitEnd(settlement: CrashSettlement): void {
    this.server?.emit(SOCKET_EVENTS.crashEnd, {
      period: settlement.period,
      crashPoint: settlement.crashPoint,
      roundHash: settlement.roundHash,
      winners: settlement.winners,
      totalPaid: settlement.totalPaid.toString(),
    });
  }
}

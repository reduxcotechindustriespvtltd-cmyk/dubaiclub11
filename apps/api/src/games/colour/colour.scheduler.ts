import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ColourMode, RoundStatus } from '@prisma/client';
import { roundWindowAt } from '@gamezone/game-math';
import { PrismaService } from '../../prisma/prisma.service';
import { ColourService } from './colour.service';
import { ColourGateway } from './colour.gateway';
import { ALL_MODES, MODE_TO_SLUG } from './colour.types';

const TICK_MS = 250;

/**
 * Drives the round clock for all four colour modes.
 *
 * Exactly one process may run this (RUN_SCHEDULER=true); every other API replica serves
 * requests only. Rounds are clock-aligned, so the scheduler never invents a schedule — it
 * just makes the database catch up with the wall clock, which is what lets it resume
 * cleanly after a restart.
 */
@Injectable()
export class ColourScheduler implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ColourScheduler.name);
  private timer?: NodeJS.Timeout;
  private ticking = false;

  constructor(
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
    private readonly colour: ColourService,
    private readonly gateway: ColourGateway,
  ) {}

  async onModuleInit(): Promise<void> {
    if (!this.config.get<boolean>('runScheduler')) {
      this.logger.log('RUN_SCHEDULER is not true; this process will not drive rounds');
      return;
    }

    await this.recover();
    await this.tick();
    this.timer = setInterval(() => void this.tick(), TICK_MS);
    this.logger.log('Colour round scheduler started');
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  /**
   * Settles anything the clock has already passed. Run once at startup so a restart in
   * the middle of a round cannot leave players' stakes in limbo.
   */
  async recover(now = new Date()): Promise<void> {
    const overdue = await this.prisma.round.findMany({
      where: { endsAt: { lte: now }, status: { not: RoundStatus.SETTLED } },
      orderBy: { endsAt: 'asc' },
      select: { period: true },
    });

    if (overdue.length === 0) return;
    this.logger.warn(`Settling ${overdue.length} round(s) that ended while the server was down`);

    for (const { period } of overdue) {
      try {
        const summary = await this.colour.settleRound(period);
        if (summary) this.gateway.emitResult(summary);
      } catch (error) {
        this.logger.error(`Could not settle ${period}: ${(error as Error).message}`);
      }
    }
  }

  async tick(now = new Date()): Promise<void> {
    if (this.ticking) return;
    this.ticking = true;
    try {
      for (const mode of ALL_MODES) await this.advance(mode, now);
    } catch (error) {
      this.logger.error(`Scheduler tick failed: ${(error as Error).message}`);
    } finally {
      this.ticking = false;
    }
  }

  private async advance(mode: ColourMode, now: Date): Promise<void> {
    const window = roundWindowAt(MODE_TO_SLUG[mode], now);

    // Settle the round that just ended before opening the one that replaces it, so the
    // result lands before players are asked to bet again.
    const previous = await this.prisma.round.findFirst({
      where: { mode, endsAt: { lte: now }, status: { not: RoundStatus.SETTLED } },
      orderBy: { endsAt: 'asc' },
      select: { period: true },
    });
    if (previous) {
      const summary = await this.colour.settleRound(previous.period);
      if (summary) this.gateway.emitResult(summary);
    }

    const existing = await this.prisma.round.findUnique({ where: { period: window.period } });
    if (!existing) {
      const opened = await this.colour.openRound(window, mode);
      this.gateway.emitOpen(mode, this.colour.publicRound(opened));
      return;
    }

    if (existing.status === RoundStatus.OPEN && now >= existing.locksAt) {
      await this.colour.lockRound(existing.period);
      this.gateway.emitLock(mode, existing.period);
    }
  }
}

import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CrashStatus } from '@prisma/client';
import { CRASH_BET_WINDOW_SECONDS, multiplierAt } from '@gamezone/game-math';
import { PrismaService } from '../../prisma/prisma.service';
import { CRASH_INTERMISSION_SECONDS, CrashService } from './crash.service';
import { CrashChainService } from './crash-chain.service';
import { CrashGateway } from './crash.gateway';

const TICK_MS = 100;

/**
 * Drives the crash round loop: betting window, run, crash, settle, pause, repeat.
 *
 * Like the colour scheduler, exactly one process runs this. On boot it settles anything
 * left mid-flight so a restart cannot strand a player's stake.
 */
@Injectable()
export class CrashScheduler implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(CrashScheduler.name);
  private timer?: NodeJS.Timeout;
  private ticking = false;

  constructor(
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
    private readonly crash: CrashService,
    private readonly chain: CrashChainService,
    private readonly gateway: CrashGateway,
  ) {}

  async onModuleInit(): Promise<void> {
    if (!this.config.get<boolean>('runScheduler')) return;

    await this.chain.ensureChain();
    await this.recover();
    this.timer = setInterval(() => void this.tick(), TICK_MS);
    this.logger.log('Crash scheduler started');
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  /**
   * A round that was running when the process died has a crash point that was fixed
   * before it started, so it can be settled exactly as it would have been.
   */
  async recover(): Promise<void> {
    const stranded = await this.prisma.crashRound.findMany({
      where: { status: { in: [CrashStatus.BETTING, CrashStatus.RUNNING, CrashStatus.CRASHED] } },
      orderBy: { betsOpenAt: 'asc' },
    });
    if (stranded.length === 0) return;

    this.logger.warn(`Settling ${stranded.length} crash round(s) left mid-flight`);
    for (const round of stranded) {
      await this.crash.crashRound(round.period);
      const settlement = await this.crash.settle(round.period);
      if (settlement) this.gateway.emitEnd(settlement);
    }
  }

  async tick(now = new Date()): Promise<void> {
    if (this.ticking) return;
    this.ticking = true;
    try {
      await this.advance(now);
    } catch (error) {
      this.logger.error(`Crash tick failed: ${(error as Error).message}`);
    } finally {
      this.ticking = false;
    }
  }

  private async advance(now: Date): Promise<void> {
    const round = await this.crash.currentRound();

    if (!round) {
      const opened = await this.crash.openRound(now);
      if (opened) this.gateway.emitBetting(this.crash.publicRound(opened, now));
      return;
    }

    if (round.status === CrashStatus.BETTING) {
      const startsAt = round.betsOpenAt.getTime() + CRASH_BET_WINDOW_SECONDS * 1000;
      if (now.getTime() >= startsAt) {
        const startedAt = new Date(startsAt);
        await this.crash.startRound(round.period, startedAt);
        this.gateway.emitStart(round.period, startedAt.toISOString());
      }
      return;
    }

    if (round.status === CrashStatus.RUNNING && round.startedAt) {
      const elapsed = now.getTime() - round.startedAt.getTime();
      if (multiplierAt(elapsed) >= (round.crashPoint as number)) {
        await this.crash.crashRound(round.period, now);
        const settlement = await this.crash.settle(round.period);
        if (settlement) this.gateway.emitEnd(settlement);
      }
      return;
    }

    // CRASHED or SETTLED: pause so the result can be read, then start the next round.
    const finishedAt = round.crashedAt ?? round.settledAt ?? now;
    if (now.getTime() - finishedAt.getTime() >= CRASH_INTERMISSION_SECONDS * 1000) {
      if (round.status === CrashStatus.CRASHED) {
        const settlement = await this.crash.settle(round.period);
        if (settlement) this.gateway.emitEnd(settlement);
      }
      const opened = await this.crash.openRound(now);
      if (opened) this.gateway.emitBetting(this.crash.publicRound(opened, now));
    }
  }
}

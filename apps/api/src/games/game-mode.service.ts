import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GameMode, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import type { GameModeConfig, ModedGame } from '../config/game-mode.config';

/** What a player is on, and how close they are to the next thing. */
export interface ModeState {
  mode: GameMode;
  /** Settled bets counted toward the trigger, after any reset has been applied. */
  settledBets: number;
  triggerBets: number;
  /** Bets left before HARD. Zero once they are there. */
  betsUntilHard: number;
  /** False when the whole feature is off; a screen then shows no badge at all. */
  enabled: boolean;
  reset: GameModeConfig['reset'];
}

/**
 * Difficulty: which mode a player is on, and when that changes.
 *
 * The rule is deliberately the dullest one that could work. A counter of settled bets
 * goes up by one each time a bet settles, and crossing a fixed threshold moves the
 * player to HARD. Nothing here reads a balance, a profit, a win streak or a session's
 * takings — not because those would be hard to read, but because a difficulty that
 * tracked them would make the published return a different number for different people,
 * and every screen on this site publishes one figure for everybody.
 *
 * The counter is derived from one column and moved with an atomic increment inside the
 * same transaction that writes the bet, so two games settling at once cannot both read
 * four and both write five.
 */
@Injectable()
export class GameModeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  get settings(): GameModeConfig {
    return this.config.getOrThrow<GameModeConfig>('gameMode');
  }

  /** Whether difficulty applies to this game at all. */
  appliesTo(game: ModedGame): boolean {
    const settings = this.settings;
    return settings.enabled && settings.games[game].enabled;
  }

  /** The return a game pays in a mode, straight from configuration. */
  rtpFor(game: ModedGame, mode: GameMode): number {
    return this.settings.games[game].rtp[mode];
  }

  /**
   * The mode a player's next bet will be settled under.
   *
   * Applies any due reset first, so a player who comes back the day after reaching HARD
   * sees NORMAL on the screen before they bet, not after.
   */
  async state(userId: string, now = new Date()): Promise<ModeState> {
    const settings = this.settings;
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { settledBets: true, gameMode: true, modeResetAt: true },
    });

    if (!settings.enabled) {
      return {
        mode: GameMode.NORMAL,
        settledBets: user.settledBets,
        triggerBets: settings.triggerBets,
        betsUntilHard: settings.triggerBets,
        enabled: false,
        reset: settings.reset,
      };
    }

    let settledBets = user.settledBets;
    if (await this.resetIfDue(userId, user.modeResetAt, now)) settledBets = 0;

    const mode = settledBets >= settings.triggerBets ? GameMode.HARD : GameMode.NORMAL;
    return {
      mode,
      settledBets,
      triggerBets: settings.triggerBets,
      betsUntilHard: Math.max(0, settings.triggerBets - settledBets),
      enabled: true,
      reset: settings.reset,
    };
  }

  /**
   * Counts one settled bet, inside the caller's transaction.
   *
   * `increment` rather than a read-then-write: the whole point of the counter is that
   * concurrent bets across different games each move it exactly once, and reading a
   * value in application code to add one to it is how that stops being true.
   */
  async countSettled(tx: Prisma.TransactionClient, userId: string, now = new Date()) {
    const settings = this.settings;
    if (!settings.enabled) return;

    const user = await tx.user.update({
      where: { id: userId },
      data: { settledBets: { increment: 1 } },
      select: { settledBets: true, gameMode: true },
    });

    const mode = user.settledBets >= settings.triggerBets ? GameMode.HARD : GameMode.NORMAL;
    // Written only on a change. The column exists so a screen can read the mode without
    // recomputing it, and so a report can group by it; rewriting the same value on every
    // bet would be a wasted row version each time.
    if (mode !== user.gameMode) {
      await tx.user.update({ where: { id: userId }, data: { gameMode: mode, modeResetAt: now } });
    }
  }

  /**
   * Clears the counter when the configured rule says a new period has started.
   *
   * Returns whether it cleared, so a caller that already read the old count knows to
   * treat it as zero rather than re-reading.
   */
  private async resetIfDue(userId: string, modeResetAt: Date | null, now: Date): Promise<boolean> {
    const settings = this.settings;
    if (settings.reset === 'never') return false;

    const due =
      settings.reset === 'daily'
        ? await this.dailyResetDue(modeResetAt, now)
        : await this.sessionResetDue(userId, now);
    if (!due) return false;

    await this.prisma.user.update({
      where: { id: userId },
      data: { settledBets: 0, gameMode: GameMode.NORMAL, modeResetAt: now },
    });
    return true;
  }

  /** True once the clock has passed midnight since the last reset. */
  private async dailyResetDue(modeResetAt: Date | null, now: Date): Promise<boolean> {
    if (!modeResetAt) return false;
    return startOfDay(modeResetAt).getTime() < startOfDay(now).getTime();
  }

  /**
   * True when the gap since the last settled bet is long enough to call it a new sitting.
   *
   * Read from the bets themselves rather than from a stored timestamp: the bet rows are
   * the record of when somebody was playing, and a second column saying the same thing
   * is a second thing that can be wrong.
   */
  private async sessionResetDue(userId: string, now: Date): Promise<boolean> {
    const last = await this.prisma.originalsBet.findFirst({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      select: { createdAt: true },
    });
    if (!last) return false;
    const idleMs = this.settings.sessionIdleMinutes * 60_000;
    return now.getTime() - last.createdAt.getTime() >= idleMs;
  }
}

/**
 * Midnight at the start of a date.
 *
 * Server time, which is the machine's zone. Worth knowing rather than hiding: a daily
 * reset happens at midnight where the server is, not where the player is, and the two
 * are the same only because this deployment runs on Asia/Kolkata.
 */
function startOfDay(at: Date): Date {
  return new Date(at.getFullYear(), at.getMonth(), at.getDate());
}

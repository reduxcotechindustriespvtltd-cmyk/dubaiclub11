import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GameMode, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { MODED_GAMES, type GameModeConfig, type ModedGame } from '../config/game-mode.config';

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
   * Whether a popup is due, and which.
   *
   * Entirely separate from the mode itself. This decides what to announce; it never
   * decides what a bet pays. With popups switched off the player still crosses into
   * hard mode on the same bet, the badge still changes and the info line still shows the
   * new return — they simply are not shown a dialog about it.
   */
  async popupDue(userId: string, now = new Date()) {
    const settings = this.settings;
    const popup = settings.popup;
    if (!settings.enabled || !popup.enabled) return { show: null as null | 'hard' | 'warning' };

    const state = await this.state(userId, now);
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { hardPopupSeenAt: true, hardWarningSeenAt: true, modeResetAt: true },
    });

    if (state.mode === 'HARD') {
      return {
        show: (await this.dueByRule(userId, user.hardPopupSeenAt, user.modeResetAt, now))
          ? ('hard' as const)
          : null,
      };
    }

    // The heads-up, shown once the player is within the configured number of bets.
    if (
      popup.warning.enabled &&
      state.betsUntilHard > 0 &&
      state.betsUntilHard <= popup.warning.atBetsLeft
    ) {
      return {
        show: (await this.dueByRule(userId, user.hardWarningSeenAt, user.modeResetAt, now))
          ? ('warning' as const)
          : null,
      };
    }

    return { show: null };
  }

  /** Records that a popup was shown, so the show-rule can honour "once". */
  async markPopupSeen(userId: string, which: 'hard' | 'warning', now = new Date()) {
    await this.prisma.user.update({
      where: { id: userId },
      data: which === 'hard' ? { hardPopupSeenAt: now } : { hardWarningSeenAt: now },
    });
  }

  /** The four show rules, each answered from what was last recorded. */
  private async dueByRule(
    userId: string,
    seenAt: Date | null,
    modeResetAt: Date | null,
    now: Date,
  ): Promise<boolean> {
    switch (this.settings.popup.show) {
      case 'once_ever':
        return seenAt === null;
      case 'once_per_day':
        return seenAt === null || startOfDay(seenAt).getTime() < startOfDay(now).getTime();
      case 'once_per_session':
        if (seenAt === null) return true;
        return (
          now.getTime() - seenAt.getTime() >= this.settings.sessionIdleMinutes * 60_000 &&
          (await this.sessionResetDue(userId, now))
        );
      case 'every_time_mode_activates':
        // Shown again each time the mode was entered afresh, which is what modeResetAt
        // moves on. Never seen, or seen before the latest switch.
        return seenAt === null || (modeResetAt !== null && seenAt < modeResetAt);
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
  /**
   * Everything a screen needs to draw the badge, the info line and the popups.
   *
   * Served from the same object the bets are settled against, so the return a player
   * reads is by construction the return they are playing at. The frontend holds no copy
   * of these values and no build-time environment of its own: changing .env and
   * restarting the API changes what the site shows.
   */
  display() {
    const settings = this.settings;
    return {
      enabled: settings.enabled,
      triggerBets: settings.triggerBets,
      reset: settings.reset,
      badge: settings.badge,
      popup: settings.popup,
      texts: settings.texts,
      games: Object.fromEntries(
        MODED_GAMES.map((game) => [
          game,
          {
            enabled: settings.games[game].enabled,
            rtp: settings.games[game].rtp,
            // The percentages a rules table shows, rounded once here rather than in
            // every component that displays them.
            rtpPercent: {
              NORMAL: Number((settings.games[game].rtp.NORMAL * 100).toFixed(2)),
              HARD: Number((settings.games[game].rtp.HARD * 100).toFixed(2)),
            },
          },
        ]),
      ),
      hard: settings.hard,
      winRate: settings.winRate,
      // What each game manages, rather than what was asked for. A board of twenty-five
      // tiles or a row of three cannot land on an arbitrary figure, and publishing the
      // request instead of the result would be publishing a number nobody is playing at.
      achievedWinRate: achievedWinRates(settings),
    };
  }
}

/**
 * The hard-mode win chance each game actually offers, as a percentage.
 *
 * Four of them take the figure directly. The rest are built from a fixed board, so they
 * land on the nearest thing their shape allows — reported here so a rules table can state
 * the real chance rather than the one that was requested.
 */
function achievedWinRates(settings: GameModeConfig): Record<string, number | null> {
  const hard = settings.hard;
  const round2 = (value: number) => Math.round(value * 100) / 100;

  return {
    dice: hard.diceMaxChance,
    hilo: hard.hiloMaxChance,
    limbo: round2((settings.games.limbo.rtp.HARD / hard.limboMinTarget) * 100),
    coinflip: round2(100 / 2 ** hard.coinflipMinStreak),
    // One tile on a board with this many mines. Opening more is the player's choice and
    // only makes it rarer, so this is the gentlest a hard board gets.
    mines: round2(((25 - hard.minesMinMines) / 25) * 100),
    // One row of the configured shape; clearing more is again the player's choice.
    tower: round2(TOWER_ROW_CHANCE[hard.towerDifficulty] * 100),
    // These three pay from a table of many outcomes rather than a single win-or-lose, so
    // there is no one chance to quote. The paytable on each screen is the honest answer.
    plinko: null,
    keno: null,
    fortune: null,
    roulette: null,
    slots: null,
    lucky7: null,
    andar_bahar: null,
    dragon_tiger: null,
    jhandi_munda: null,
    crash: null,
  };
}

/** Safe tiles over total tiles, for each tower shape. */
const TOWER_ROW_CHANCE: Record<string, number> = {
  EASY: 3 / 4,
  MEDIUM: 2 / 3,
  HARD: 1 / 2,
  EXPERT: 1 / 3,
  MASTER: 1 / 4,
};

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

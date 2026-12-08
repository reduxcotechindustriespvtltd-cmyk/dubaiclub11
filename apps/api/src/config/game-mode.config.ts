/**
 * Difficulty modes, and every number that distinguishes them.
 *
 * One module reads the environment for all of this. No game file touches `process.env`,
 * so the answer to "where did this RTP come from" is always the same place, and the
 * figure a screen publishes is read from the same object the bet is settled against.
 *
 * Everything is validated at startup. An RTP outside 0.80–0.99, a trigger that is not a
 * positive whole number, or a reset rule that is not one of the three accepted words
 * stops the process with the offending variable named. Nothing falls back quietly: a
 * silent default here would mean a game paying a rate nobody chose.
 */

import { MESSAGES } from './game-mode.messages';

export const GAME_MODES = ['NORMAL', 'HARD'] as const;
export type GameMode = (typeof GAME_MODES)[number];

export const RESET_RULES = ['never', 'daily', 'per_session'] as const;
export type ResetRule = (typeof RESET_RULES)[number];

/**
 * The games difficulty can apply to.
 *
 * Fifteen are single-player games settled through `OriginalsService.play`, where a mode
 * is applied once and holds everywhere.
 *
 * Crash is the exception and is handled differently. Its round is shared: one crash point,
 * drawn from a hash chain fixed before anybody bet, identical for every player in the
 * round. That point is never touched — moving it per player would break the published
 * chain. What a cash-out *pays* is scaled instead, and the mode is stamped on the bet when
 * it is placed, so a player who crosses the trigger mid-round still finishes that round at
 * the rate they started it.
 *
 * Colour prediction is deliberately absent. It copies its payout table onto each round at
 * open time and publishes that table to everybody playing it, so a per-player return would
 * make the published table untrue for whoever was not on the default. It stays NORMAL for
 * everyone, and the fairness page says so.
 */
export const MODED_GAMES = [
  'dice',
  'limbo',
  'mines',
  'plinko',
  'keno',
  'tower',
  'fortune',
  'roulette',
  'slots',
  'lucky7',
  'andar_bahar',
  'dragon_tiger',
  'hilo',
  'coinflip',
  'jhandi_munda',
  'crash',
] as const;
export type ModedGame = (typeof MODED_GAMES)[number];

/** The floor and ceiling any configured return has to sit inside. */
export const RTP_MIN = 0.8;
export const RTP_MAX = 0.99;

export interface GameModeRtp {
  NORMAL: number;
  HARD: number;
}

export interface GameModeConfig {
  /** Master switch. Off means every player stays in NORMAL whatever else is set. */
  enabled: boolean;
  /** Settled bets, across all games, before a player moves to HARD. */
  triggerBets: number;
  reset: ResetRule;
  /**
   * What ends a session, for the `per_session` reset rule: this many minutes with no
   * settled bet. A session has to be defined by something, and a gap in play is the
   * only signal that does not depend on a browser staying open.
   */
  sessionIdleMinutes: number;
  /**
   * The chance of winning a hard-mode bet, as a percentage.
   *
   * One number that sets how often hard mode pays, across every game. 5 means roughly
   * five wins in a hundred; what a win pays follows from it and the configured return,
   * because return is chance times payout and the return is fixed — make winning five
   * times rarer and each win is worth five times more.
   *
   * Games whose odds are a continuous dial (dice, limbo, hi-lo, coin flip) land exactly
   * on it. Games built from a fixed board — mines has twenty-five tiles, a tower row has
   * three or four — can only get as close as their shape allows, and `achievedWinRate`
   * below reports what each one actually manages rather than repeating the request.
   */
  winRate: number;
  /** Per game: whether difficulty applies at all, and the return in each mode. */
  games: Record<ModedGame, { enabled: boolean; rtp: GameModeRtp }>;
  badge: BadgeConfig;
  popup: PopupConfig;
  texts: TextConfig;
  /** What HARD changes about each game beyond the return. */
  hard: {
    /** Dice: the largest win chance a HARD bet may take, in percent. */
    diceMaxChance: number;
    /** Limbo: the smallest target a HARD bet may take. */
    limboMinTarget: number;
    /** Mines: the fewest mines a HARD board may carry. */
    minesMinMines: number;
    /** Plinko: the risk table a HARD drop uses, whatever was asked for. */
    plinkoRisk: 'LOW' | 'MEDIUM' | 'HIGH';
    /** Keno: the risk table a HARD draw uses. */
    kenoRisk: 'LOW' | 'CLASSIC' | 'MEDIUM' | 'HIGH';
    /** Tower: the difficulty a HARD climb uses, which decides safe tiles per row. */
    towerDifficulty: 'EASY' | 'MEDIUM' | 'HARD' | 'EXPERT' | 'MASTER';
    /** Fortune: the risk table a HARD spin uses. */
    fortuneRisk: 'LOW' | 'MEDIUM' | 'HIGH';
    /** Hi-Lo: the largest win chance a HARD call may take, in percent. */
    hiloMaxChance: number;
    /** Coin Flip: the fewest flips a HARD streak must run to. */
    coinflipMinStreak: number;
  };
}

export const BADGE_SIZES = ['sm', 'md', 'lg'] as const;
export type BadgeSize = (typeof BADGE_SIZES)[number];

export const BADGE_POSITIONS = ['top_left', 'top_right', 'above_bet_button'] as const;
export type BadgePosition = (typeof BADGE_POSITIONS)[number];

export const BADGE_ANIMATIONS = ['none', 'pulse', 'glow'] as const;
export type BadgeAnimation = (typeof BADGE_ANIMATIONS)[number];

export interface BadgeConfig {
  /** Per mode: what it says, how it looks. There is no switch to hide it. */
  text: Record<GameMode, string>;
  color: Record<GameMode, string>;
  textColor: Record<GameMode, string>;
  icon: Record<GameMode, string | null>;
  size: BadgeSize;
  position: BadgePosition;
  animationHard: BadgeAnimation;
}

export const POPUP_SHOW_RULES = [
  'once_ever',
  'once_per_session',
  'once_per_day',
  'every_time_mode_activates',
] as const;
export type PopupShowRule = (typeof POPUP_SHOW_RULES)[number];

export const POPUP_ANIMATIONS = ['none', 'fade', 'zoom', 'shake', 'confetti'] as const;
export type PopupAnimation = (typeof POPUP_ANIMATIONS)[number];

export const POPUP_POSITIONS = ['center', 'top', 'bottom'] as const;
export type PopupPosition = (typeof POPUP_POSITIONS)[number];

export interface PopupConfig {
  /**
   * Whether the popup appears. Nothing else.
   *
   * It does not gate the mode, the counter, the return or the payouts — those happen
   * whether or not anybody is told about them in a dialog. The badge and the per-bet
   * info line are the disclosure; the popup is an announcement on top of it.
   */
  enabled: boolean;
  show: PopupShowRule;
  /** 0 means it stays until the player closes it. */
  durationMs: number;
  dismissible: boolean;
  animation: PopupAnimation;
  themeColor: string;
  imageUrl: string | null;
  soundEnabled: boolean;
  position: PopupPosition;
  title: string;
  body: string;
  buttonText: string;
  warning: {
    enabled: boolean;
    /** Shown when this many bets remain before the switch. */
    atBetsLeft: number;
    title: string;
    body: string;
  };
}

export interface TextConfig {
  /** Must contain {betsLeft}. */
  counter: string;
  /** Must contain {winChance}, {multiplier} and {rtp}. */
  infoLine: string;
  fairnessHeading: string;
  fairnessBody: string;
}

/* ----------------------------- reading and checking ----------------------------- */

function flag(name: string, fallback: boolean): boolean {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  const value = raw.trim().toLowerCase();
  if (value === 'true' || value === '1') return true;
  if (value === 'false' || value === '0') return false;
  throw new Error(`${name} must be true or false, not ${JSON.stringify(raw)}`);
}

function positiveInt(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 1) {
    throw new Error(`${name} must be a whole number of 1 or more, not ${JSON.stringify(raw)}`);
  }
  return value;
}

function rtp(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  const value = Number(raw);
  if (!Number.isFinite(value)) {
    throw new Error(`${name} must be a number, not ${JSON.stringify(raw)}`);
  }
  if (value < RTP_MIN || value > RTP_MAX) {
    throw new Error(
      `${name} must be between ${RTP_MIN} and ${RTP_MAX}, not ${value}. ` +
        `This is the share of stakes the game returns to players, so 0.95 means 95%.`,
    );
  }
  return value;
}

function oneOf<T extends string>(name: string, allowed: readonly T[], fallback: T): T {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  const value = raw.trim() as T;
  if (!allowed.includes(value)) {
    throw new Error(`${name} must be one of ${allowed.join(', ')}, not ${JSON.stringify(raw)}`);
  }
  return value;
}

/** Percent, for the one setting that is a chance rather than a share. */
function percent(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  const value = Number(raw);
  if (!Number.isFinite(value) || value <= 0 || value >= 100) {
    throw new Error(
      `${name} must be a percentage above 0 and below 100, not ${JSON.stringify(raw)}`,
    );
  }
  return value;
}

function minimum(name: string, fallback: number, floor: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  const value = Number(raw);
  if (!Number.isFinite(value) || value < floor) {
    throw new Error(`${name} must be a number of ${floor} or more, not ${JSON.stringify(raw)}`);
  }
  return value;
}

/**
 * The rarest bet each fixed-odds game offers, as a fraction.
 *
 * These games have no dial: a player picks a side, and the side has the chance it has.
 * If even the rarest pick wins more often than hard mode allows, there is no bet in that
 * game that qualifies — so rather than refuse every one of them and leave the game
 * unplayable, hard mode simply does not apply to it and it stays normal for everybody.
 *
 * Derived rather than listed as on/off, so raising the win rate brings a game back on
 * its own: Dragon Tiger's tie is 5.9%, which qualifies at 10% and not at 5%.
 */
const RAREST_PICK: Partial<Record<ModedGame, number>> = {
  andar_bahar: 0.485,
  dragon_tiger: 0.059,
  lucky7: 0.167,
  jhandi_munda: 0.665,
  roulette: 1 / 37,
};

/**
 * The games the brief named. Anything else stays in NORMAL until somebody turns it on
 * deliberately, so a game nobody has priced for HARD cannot acquire a return by
 * inheriting a default.
 */
const DEFAULT_GAME_ENABLED: Record<ModedGame, boolean> = {
  dice: true,
  limbo: true,
  mines: true,
  plinko: true,
  keno: true,
  tower: true,
  fortune: true,
  roulette: true,
  slots: true,
  lucky7: true,
  andar_bahar: true,
  dragon_tiger: true,
  hilo: true,
  coinflip: true,
  jhandi_munda: true,
  crash: true,
};

/** Today's published returns, so NORMAL is exactly what the site already pays. */
const DEFAULT_NORMAL_RTP: Record<ModedGame, number> = {
  dice: 0.99,
  limbo: 0.99,
  mines: 0.99,
  plinko: 0.99,
  keno: 0.99,
  tower: 0.99,
  fortune: 0.99,
  roulette: 36 / 37,
  slots: 0.96,
  lucky7: 0.99,
  andar_bahar: 0.99,
  dragon_tiger: 0.99,
  hilo: 0.99,
  coinflip: 0.99,
  jhandi_munda: 0.98,
  // Crash returns 100/101 at every target, which is where its natural rate comes from.
  crash: 100 / 101,
};

/** A deliberately mild default: a real drop, but nothing a player would call a cliff. */
const DEFAULT_HARD_RTP: Record<ModedGame, number> = {
  dice: 0.95,
  limbo: 0.95,
  mines: 0.95,
  plinko: 0.95,
  keno: 0.95,
  tower: 0.95,
  fortune: 0.95,
  roulette: 0.95,
  slots: 0.92,
  lucky7: 0.95,
  andar_bahar: 0.95,
  dragon_tiger: 0.95,
  hilo: 0.95,
  coinflip: 0.95,
  jhandi_munda: 0.94,
  crash: 0.95,
};

const round2 = (value: number) => Math.round(value * 100) / 100;

/**
 * The fewest mines that bring one tile at or under `chance`, within the board's limits.
 *
 * Twenty-five tiles and at least one safe one, so the hardest a single pick gets is one
 * in twenty-five. A request below that is answered with the hardest board there is.
 */
function minesForChance(chance: number): number {
  for (let mines = 1; mines <= 24; mines += 1) {
    if ((25 - mines) / 25 <= chance) return mines;
  }
  return 24;
}

/** `dice` -> `DICE`, for building variable names. */
const envName = (game: ModedGame) => game.toUpperCase();

export function loadGameModeConfig(): GameModeConfig {
  // The dial everything below is derived from. An explicit per-game variable still wins,
  // so a single game can be tuned away from the common figure without abandoning it.
  const winRate = percent('HARD_MODE_WIN_RATE', 5);
  const chance = winRate / 100;

  /** Whether this game has any bet at or under the configured win rate. */
  const canReachRate = (game: ModedGame, rate: number) => {
    const rarest = RAREST_PICK[game];
    return rarest === undefined || rarest <= rate / 100;
  };

  const games = Object.fromEntries(
    MODED_GAMES.map((game) => {
      const key = envName(game);
      return [
        game,
        {
          enabled: flag(
            `HARD_MODE_ENABLED_${key}`,
            // Off by default where the game has no bet rare enough to meet the rate.
            DEFAULT_GAME_ENABLED[game] && canReachRate(game, winRate),
          ),
          rtp: {
            NORMAL: rtp(`${key}_RTP_NORMAL`, DEFAULT_NORMAL_RTP[game]),
            HARD: rtp(`${key}_RTP_HARD`, DEFAULT_HARD_RTP[game]),
          },
        },
      ];
    }),
  ) as GameModeConfig['games'];

  // A HARD return above its NORMAL one is almost certainly two variables swapped, and it
  // would make the harder mode the better bet. Caught here rather than discovered later
  // in a revenue report.
  for (const game of MODED_GAMES) {
    const { NORMAL, HARD } = games[game].rtp;
    if (HARD > NORMAL) {
      throw new Error(
        `${envName(game)}_RTP_HARD (${HARD}) is higher than ${envName(game)}_RTP_NORMAL ` +
          `(${NORMAL}). Hard mode would pay better than normal mode — check the two values.`,
      );
    }
  }

  return {
    enabled: flag('HARD_MODE_ENABLED', false),
    winRate,
    triggerBets: positiveInt('HARD_MODE_TRIGGER_BETS', 5),
    reset: oneOf('HARD_MODE_RESET', RESET_RULES, 'never'),
    sessionIdleMinutes: positiveInt('HARD_MODE_SESSION_IDLE_MINUTES', 30),
    games,
    hard: {
      // A continuous dial: the player picks a chance, so the cap is the figure itself.
      diceMaxChance: percent('DICE_HARD_MAX_CHANCE', winRate),
      // Limbo prices a target at rtp/target, so the target that gives this chance is
      // rtp divided by it.
      limboMinTarget: minimum('LIMBO_HARD_MIN_TARGET', round2(games.limbo.rtp.HARD / chance), 1.01),
      // A board of twenty-five tiles cannot be made arbitrarily hard: with m mines, one
      // tile is (25-m)/25, so twenty-four mines is the floor at 4%. Asked for less than
      // that, it goes as far as the board goes.
      minesMinMines: positiveInt('MINES_HARD_MIN_MINES', minesForChance(chance)),
      plinkoRisk: oneOf('PLINKO_HARD_RISK', ['LOW', 'MEDIUM', 'HIGH'] as const, 'HIGH'),
      kenoRisk: oneOf('KENO_HARD_RISK', ['LOW', 'CLASSIC', 'MEDIUM', 'HIGH'] as const, 'HIGH'),
      // Each row is one in three or one in four; the shape with the lowest per-row
      // chance is the hardest this game has.
      towerDifficulty: oneOf(
        'TOWER_HARD_DIFFICULTY',
        ['EASY', 'MEDIUM', 'HARD', 'EXPERT', 'MASTER'] as const,
        chance <= 0.25 ? 'MASTER' : 'EXPERT',
      ),
      fortuneRisk: oneOf('FORTUNE_HARD_RISK', ['LOW', 'MEDIUM', 'HIGH'] as const, 'HIGH'),
      hiloMaxChance: percent('HILO_HARD_MAX_CHANCE', winRate),
      // Each flip halves the chance, so the streak that first drops under the figure is
      // the base-two logarithm of its reciprocal, rounded up.
      coinflipMinStreak: positiveInt(
        'COINFLIP_HARD_MIN_STREAK',
        Math.max(1, Math.ceil(Math.log2(1 / chance))),
      ),
    },
    badge: loadBadge(),
    popup: loadPopup(),
    texts: loadTexts(),
  };
}

/* ------------------------ badge, popup and text loading ------------------------ */

/** #rgb or #rrggbb only. No alpha: a badge that can be made transparent is hideable. */
function colour(name: string, fallback: string): string {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  const value = raw.trim();
  if (!/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(value)) {
    throw new Error(
      `${name} must be a hex colour like #1b2a4a or #fff, not ${JSON.stringify(raw)}. ` +
        `Colours with transparency are not accepted: the badge has to stay visible.`,
    );
  }
  return value.toLowerCase();
}

function text(name: string, fallback: string, requires: string[] = []): string {
  const raw = process.env[name];
  const value = raw === undefined || raw === '' ? fallback : raw;
  if (value.trim() === '') {
    throw new Error(`${name} cannot be empty.`);
  }
  const missing = requires.filter((token) => !value.includes(token));
  if (missing.length > 0) {
    throw new Error(
      `${name} must contain ${missing.join(' and ')}. ` +
        `Those are filled in with the live figures, and without them a player would be ` +
        `shown a sentence with the numbers missing. Current value: ${JSON.stringify(value)}`,
    );
  }
  return value;
}

function wholeNumber(name: string, fallback: number, floor = 0): number {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < floor) {
    throw new Error(
      `${name} must be a whole number of ${floor} or more, not ${JSON.stringify(raw)}`,
    );
  }
  return value;
}

function optional(name: string): string | null {
  const raw = process.env[name];
  return raw === undefined || raw.trim() === '' ? null : raw.trim();
}

/** One channel of sRGB, linearised. The first half of a contrast ratio. */
function channel(value: number): number {
  const v = value / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
}

function luminance(hex: string): number {
  const full = hex.length === 4 ? `#${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}` : hex;
  const r = parseInt(full.slice(1, 3), 16);
  const g = parseInt(full.slice(3, 5), 16);
  const b = parseInt(full.slice(5, 7), 16);
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

/** WCAG contrast ratio between two colours: 1 is identical, 21 is black on white. */
export function contrastRatio(foreground: string, background: string): number {
  const a = luminance(foreground);
  const b = luminance(background);
  const [light, dark] = a > b ? [a, b] : [b, a];
  return (light + 0.05) / (dark + 0.05);
}

/** WCAG AA for normal-size text. Badge text is small, so the stricter figure applies. */
const MIN_CONTRAST = 4.5;

function assertReadable(mode: GameMode, textColour: string, background: string) {
  const ratio = contrastRatio(textColour, background);
  if (ratio < MIN_CONTRAST) {
    throw new Error(
      `BADGE_TEXT_COLOR_${mode} (${textColour}) on BADGE_COLOR_${mode} (${background}) has a ` +
        `contrast ratio of ${ratio.toFixed(2)}:1. It must be at least ${MIN_CONTRAST}:1 so the ` +
        `badge stays readable — the mode a player is betting under cannot be made invisible.`,
    );
  }
}

function loadBadge(): BadgeConfig {
  const badge: BadgeConfig = {
    text: {
      NORMAL: text('BADGE_TEXT_NORMAL', 'NORMAL'),
      HARD: text('BADGE_TEXT_HARD', 'HARD'),
    },
    color: {
      NORMAL: colour('BADGE_COLOR_NORMAL', '#e8eefc'),
      HARD: colour('BADGE_COLOR_HARD', '#7f1d1d'),
    },
    textColor: {
      NORMAL: colour('BADGE_TEXT_COLOR_NORMAL', '#1e3a8a'),
      HARD: colour('BADGE_TEXT_COLOR_HARD', '#fff1f2'),
    },
    icon: {
      NORMAL: optional('BADGE_ICON_NORMAL'),
      HARD: optional('BADGE_ICON_HARD'),
    },
    size: oneOf('BADGE_SIZE', BADGE_SIZES, 'md'),
    position: oneOf('BADGE_POSITION', BADGE_POSITIONS, 'top_right'),
    animationHard: oneOf('BADGE_ANIMATION_HARD', BADGE_ANIMATIONS, 'pulse'),
  };

  // Two modes that read the same give a player no way to tell them apart, which is the
  // one thing the badge exists to do.
  if (badge.text.NORMAL.trim() === badge.text.HARD.trim()) {
    throw new Error(
      `BADGE_TEXT_HARD must differ from BADGE_TEXT_NORMAL. Both are ` +
        `${JSON.stringify(badge.text.HARD)}, so the badge would look the same in both modes.`,
    );
  }

  assertReadable('NORMAL', badge.textColor.NORMAL, badge.color.NORMAL);
  assertReadable('HARD', badge.textColor.HARD, badge.color.HARD);

  return badge;
}

function loadPopup(): PopupConfig {
  return {
    enabled: flag('HARD_MODE_POPUP_ENABLED', true),
    show: oneOf('HARD_MODE_POPUP_SHOW', POPUP_SHOW_RULES, 'once_ever'),
    durationMs: wholeNumber('HARD_MODE_POPUP_DURATION_MS', 0),
    dismissible: flag('HARD_MODE_POPUP_DISMISSIBLE', true),
    animation: oneOf('HARD_MODE_POPUP_ANIMATION', POPUP_ANIMATIONS, 'zoom'),
    themeColor: colour('HARD_MODE_POPUP_THEME_COLOR', '#7f1d1d'),
    imageUrl: optional('HARD_MODE_POPUP_IMAGE_URL'),
    soundEnabled: flag('HARD_MODE_POPUP_SOUND_ENABLED', true),
    position: oneOf('HARD_MODE_POPUP_POSITION', POPUP_POSITIONS, 'center'),
    title: text('HARD_MODE_POPUP_TITLE', MESSAGES.popupTitle),
    body: text('HARD_MODE_POPUP_BODY', MESSAGES.popupBody),
    buttonText: text('HARD_MODE_POPUP_BUTTON_TEXT', MESSAGES.popupButton),
    warning: {
      enabled: flag('HARD_MODE_WARNING_POPUP_ENABLED', true),
      atBetsLeft: positiveInt('HARD_MODE_WARNING_AT_BETS_LEFT', 1),
      title: text('HARD_MODE_WARNING_POPUP_TITLE', MESSAGES.warningTitle),
      body: text('HARD_MODE_WARNING_POPUP_BODY', MESSAGES.warningBody),
    },
  };
}

function loadTexts(): TextConfig {
  return {
    // The two disclosure lines carry required placeholders. A wording change is welcome;
    // a wording change that drops the numbers is a disclosure that discloses nothing, so
    // it is refused at startup rather than shipped.
    counter: text('TEXT_MODE_COUNTER', MESSAGES.counter, ['{betsLeft}']),
    infoLine: text('TEXT_BET_INFO_LINE', MESSAGES.infoLine, [
      '{winChance}',
      '{multiplier}',
      '{rtp}',
    ]),
    fairnessHeading: text('TEXT_FAIRNESS_HEADING', MESSAGES.fairnessHeading),
    fairnessBody: text('TEXT_FAIRNESS_BODY', MESSAGES.fairnessBody),
  };
}

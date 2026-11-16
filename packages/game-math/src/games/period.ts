import { LOCK_SECONDS, MODE_SECONDS } from './colour.js';
import type { ColourMode } from '../types.js';

/**
 * Round clock for the shared-round games.
 *
 * Every mode runs its own series of clock-aligned rounds in UTC, so the same period id
 * identifies the same wall-clock window on every server and every client. Period ids are
 * `YYYYMMDD` + a three-character mode code + the zero-padded sequence of the round within
 * that UTC day, e.g. `2026111630S0042`.
 */
export const MODE_CODES: Record<ColourMode, string> = {
  '30s': '30S',
  '1m': '01M',
  '3m': '03M',
  '5m': '05M',
};

const CODE_TO_MODE: Record<string, ColourMode> = Object.fromEntries(
  Object.entries(MODE_CODES).map(([mode, code]) => [code, mode as ColourMode]),
) as Record<string, ColourMode>;

const MS_PER_DAY = 86_400_000;

export interface RoundWindow {
  mode: ColourMode;
  period: string;
  sequence: number;
  startsAt: Date;
  locksAt: Date;
  endsAt: Date;
}

function utcDayStart(at: Date): number {
  return Math.floor(at.getTime() / MS_PER_DAY) * MS_PER_DAY;
}

function formatDay(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10).replace(/-/g, '');
}

export function periodId(mode: ColourMode, sequence: number, dayStartMs: number): string {
  return `${formatDay(dayStartMs)}${MODE_CODES[mode]}${String(sequence).padStart(4, '0')}`;
}

/** The round of `mode` that contains the instant `at`. */
export function roundWindowAt(mode: ColourMode, at: Date): RoundWindow {
  const dayStart = utcDayStart(at);
  const lengthMs = MODE_SECONDS[mode] * 1000;
  const index = Math.floor((at.getTime() - dayStart) / lengthMs);
  return windowFromIndex(mode, dayStart, index);
}

function windowFromIndex(mode: ColourMode, dayStartMs: number, index: number): RoundWindow {
  const lengthMs = MODE_SECONDS[mode] * 1000;
  const startsAt = dayStartMs + index * lengthMs;
  const endsAt = startsAt + lengthMs;
  return {
    mode,
    period: periodId(mode, index + 1, dayStartMs),
    sequence: index + 1,
    startsAt: new Date(startsAt),
    locksAt: new Date(endsAt - LOCK_SECONDS * 1000),
    endsAt: new Date(endsAt),
  };
}

/** The round that follows the one containing `at`, rolling into the next UTC day cleanly. */
export function nextRoundWindow(mode: ColourMode, at: Date): RoundWindow {
  const current = roundWindowAt(mode, at);
  return roundWindowAt(mode, current.endsAt);
}

/** Every round window of `mode` that starts at or after `from` and before `until`. */
export function roundWindowsBetween(mode: ColourMode, from: Date, until: Date): RoundWindow[] {
  const windows: RoundWindow[] = [];
  let cursor = roundWindowAt(mode, from);
  while (cursor.startsAt < until) {
    windows.push(cursor);
    cursor = roundWindowAt(mode, cursor.endsAt);
  }
  return windows;
}

export function parsePeriod(period: string): { mode: ColourMode; sequence: number; day: string } {
  const match = /^(\d{8})(30S|01M|03M|05M)(\d{4})$/.exec(period);
  if (!match) throw new RangeError(`malformed period id: ${period}`);
  return {
    day: match[1] as string,
    mode: CODE_TO_MODE[match[2] as string] as ColourMode,
    sequence: Number(match[3]),
  };
}

export function isBettingOpen(window: RoundWindow, at: Date): boolean {
  return at >= window.startsAt && at < window.locksAt;
}

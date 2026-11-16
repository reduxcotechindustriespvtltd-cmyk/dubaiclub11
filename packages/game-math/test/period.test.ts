import { describe, expect, it } from 'vitest';
import {
  MODE_CODES,
  isBettingOpen,
  nextRoundWindow,
  parsePeriod,
  periodId,
  roundWindowAt,
  roundWindowsBetween,
} from '../src/games/period.js';
import { LOCK_SECONDS, MODE_SECONDS } from '../src/games/colour.js';
import type { ColourMode } from '../src/types.js';

const MODES: ColourMode[] = ['30s', '1m', '3m', '5m'];

describe('round clock', () => {
  it('aligns the first round of the day to midnight UTC', () => {
    for (const mode of MODES) {
      const window = roundWindowAt(mode, new Date('2026-11-16T00:00:00.000Z'));
      expect(window.sequence).toBe(1);
      expect(window.startsAt.toISOString()).toBe('2026-11-16T00:00:00.000Z');
      expect(window.endsAt.getTime() - window.startsAt.getTime()).toBe(MODE_SECONDS[mode] * 1000);
    }
  });

  it('builds period ids as day + mode code + sequence', () => {
    const window = roundWindowAt('30s', new Date('2026-11-16T00:20:10.000Z'));
    expect(window.period).toBe('2026111630S0041');
    expect(window.sequence).toBe(41);
    expect(periodId('5m', 7, Date.UTC(2026, 10, 16))).toBe('2026111605M0007');
  });

  it('gives every mode its own fixed-width code', () => {
    for (const mode of MODES) expect(MODE_CODES[mode]).toHaveLength(3);
  });

  it('round-trips a period id', () => {
    const parsed = parsePeriod('2026111603M0123');
    expect(parsed).toEqual({ day: '20261116', mode: '3m', sequence: 123 });
  });

  it('rejects a malformed period id', () => {
    expect(() => parsePeriod('nonsense')).toThrow(RangeError);
    expect(() => parsePeriod('2026111607M0001')).toThrow(RangeError);
  });

  it('locks betting in the final seconds', () => {
    const window = roundWindowAt('1m', new Date('2026-11-16T10:00:30.000Z'));
    expect(window.locksAt.getTime()).toBe(window.endsAt.getTime() - LOCK_SECONDS * 1000);
    expect(isBettingOpen(window, new Date('2026-11-16T10:00:30.000Z'))).toBe(true);
    expect(isBettingOpen(window, window.locksAt)).toBe(false);
    expect(isBettingOpen(window, new Date('2026-11-16T10:00:58.000Z'))).toBe(false);
  });

  it('rolls into the next UTC day without a gap or a duplicate', () => {
    const last = roundWindowAt('5m', new Date('2026-11-16T23:59:59.000Z'));
    expect(last.sequence).toBe(288);
    const next = nextRoundWindow('5m', new Date('2026-11-16T23:59:59.000Z'));
    expect(next.sequence).toBe(1);
    expect(next.period).toBe('2026111705M0001');
    expect(next.startsAt.getTime()).toBe(last.endsAt.getTime());
  });

  it('produces exactly one round per slot across a day', () => {
    for (const mode of MODES) {
      const windows = roundWindowsBetween(
        mode,
        new Date('2026-11-16T00:00:00.000Z'),
        new Date('2026-11-17T00:00:00.000Z'),
      );
      expect(windows).toHaveLength(86_400 / MODE_SECONDS[mode]);
      expect(new Set(windows.map((w) => w.period)).size).toBe(windows.length);
      windows.forEach((w, i) => {
        if (i > 0) expect(w.startsAt.getTime()).toBe((windows[i - 1] as typeof w).endsAt.getTime());
      });
    }
  });

  it('resolves the same window for any instant inside it', () => {
    const a = roundWindowAt('3m', new Date('2026-11-16T12:01:00.000Z'));
    const b = roundWindowAt('3m', new Date('2026-11-16T12:02:59.999Z'));
    expect(a.period).toBe(b.period);
  });
});

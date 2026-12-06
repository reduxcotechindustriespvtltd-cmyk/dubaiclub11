import { describe, expect, it } from 'vitest';
import {
  COLOUR_MODES,
  DEFAULT_COLOUR_PAYOUTS,
  colourMultiplier,
  colourPayout,
  colourResult,
  colourRtp,
  coloursForDigit,
  describeDigit,
  kindForPick,
  sizeForDigit,
} from '../src/games/colour.js';
import type { ColourPick } from '../src/types.js';

describe('colour mapping', () => {
  it('maps every digit exactly as documented in the rules screen', () => {
    expect(coloursForDigit(0)).toEqual(['RED', 'VIOLET']);
    expect(coloursForDigit(5)).toEqual(['GREEN', 'VIOLET']);
    for (const d of [1, 3, 7, 9]) expect(coloursForDigit(d)).toEqual(['GREEN']);
    for (const d of [2, 4, 6, 8]) expect(coloursForDigit(d)).toEqual(['RED']);
  });

  it('splits sizes at the midpoint', () => {
    for (let d = 0; d <= 4; d += 1) expect(sizeForDigit(d)).toBe('SMALL');
    for (let d = 5; d <= 9; d += 1) expect(sizeForDigit(d)).toBe('BIG');
  });

  it('rejects digits outside 0-9', () => {
    expect(() => describeDigit(10)).toThrow(RangeError);
    expect(() => describeDigit(-1)).toThrow(RangeError);
    expect(() => describeDigit(1.5)).toThrow(RangeError);
  });

  it('classifies picks into bet kinds', () => {
    expect(kindForPick('GREEN')).toBe('COLOUR');
    expect(kindForPick('VIOLET')).toBe('COLOUR');
    expect(kindForPick('BIG')).toBe('SIZE');
    expect(kindForPick('SMALL')).toBe('SIZE');
    expect(kindForPick('7')).toBe('NUMBER');
  });

  it('exposes all four round modes', () => {
    expect(COLOUR_MODES).toEqual(['30s', '1m', '3m', '5m']);
  });
});

describe('colour payouts', () => {
  it('pays the reduced colour multiplier on the violet digits', () => {
    expect(colourMultiplier('RED', 2)).toBe(2);
    expect(colourMultiplier('RED', 0)).toBe(1.5);
    expect(colourMultiplier('GREEN', 1)).toBe(2);
    expect(colourMultiplier('GREEN', 5)).toBe(1.5);
  });

  it('pays violet only on 0 and 5', () => {
    for (let d = 0; d <= 9; d += 1) {
      expect(colourMultiplier('VIOLET', d)).toBe(d === 0 || d === 5 ? 4.5 : 0);
    }
  });

  it('pays an exact number at 9x and nothing otherwise', () => {
    expect(colourMultiplier('7', 7)).toBe(9);
    expect(colourMultiplier('7', 8)).toBe(0);
  });

  it('pays big and small at 1.96x', () => {
    expect(colourMultiplier('BIG', 9)).toBe(1.96);
    expect(colourMultiplier('BIG', 4)).toBe(0);
    expect(colourMultiplier('SMALL', 4)).toBe(1.96);
    expect(colourMultiplier('SMALL', 9)).toBe(0);
  });

  it('settles stakes in whole Rupees, rounding down', () => {
    expect(colourPayout('BIG', 9, 101n)).toBe(197n); // 101 * 1.96 = 197.96
    expect(colourPayout('BIG', 4, 101n)).toBe(0n);
    expect(colourPayout('GREEN', 3, 1000n)).toBe(2000n);
    expect(colourPayout('5', 5, 10n)).toBe(90n);
  });

  it('never loses or creates Rupees through float drift on large stakes', () => {
    expect(colourPayout('BIG', 5, 10_000n)).toBe(19_600n);
    expect(colourPayout('VIOLET', 0, 9_999n)).toBe(44_995n); // 9999 * 4.5 = 44995.5
  });

  it('honours configured multipliers instead of hard-coded ones', () => {
    const payouts = { ...DEFAULT_COLOUR_PAYOUTS, size: 1.9 };
    expect(colourMultiplier('BIG', 7, payouts)).toBe(1.9);
    expect(colourPayout('BIG', 7, 100n, payouts)).toBe(190n);
  });

  it('has the documented theoretical return for every pick', () => {
    expect(colourRtp('GREEN')).toBeCloseTo(0.95, 10);
    expect(colourRtp('RED')).toBeCloseTo(0.95, 10);
    expect(colourRtp('VIOLET')).toBeCloseTo(0.9, 10);
    expect(colourRtp('BIG')).toBeCloseTo(0.98, 10);
    expect(colourRtp('SMALL')).toBeCloseTo(0.98, 10);
    for (let d = 0; d <= 9; d += 1) {
      expect(colourRtp(String(d) as ColourPick)).toBeCloseTo(0.9, 10);
    }
  });

  it('never returns more than the stake on average', () => {
    const picks: ColourPick[] = ['GREEN', 'RED', 'VIOLET', 'BIG', 'SMALL', '0', '9'];
    for (const pick of picks) expect(colourRtp(pick)).toBeLessThan(1);
  });
});

describe('colour result derivation', () => {
  it('depends only on the revealed seed and the period id', () => {
    const first = colourResult('seed-1', '2026111630S0001');
    expect(first).toEqual(colourResult('seed-1', '2026111630S0001'));
    expect(first.digit).toBe(6);
    expect(first.colours).toEqual(['RED']);
    expect(first.size).toBe('BIG');
  });

  it('produces a full spread of digits across many rounds', () => {
    const seen = new Set<number>();
    for (let i = 0; i < 300; i += 1) seen.add(colourResult('seed-2', `p${i}`).digit);
    expect(seen.size).toBe(10);
  });
});

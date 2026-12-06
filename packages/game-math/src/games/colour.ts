import { unbiasedDigit } from '../fair/commit-reveal.js';
import type { Colour, ColourMode, ColourPick, ColourResult, Size } from '../types.js';

export const COLOUR_MODES: readonly ColourMode[] = ['30s', '1m', '3m', '5m'] as const;

export const MODE_SECONDS: Record<ColourMode, number> = {
  '30s': 30,
  '1m': 60,
  '3m': 180,
  '5m': 300,
};

/** No new bets in the final seconds of a round. */
export const LOCK_SECONDS = 5;

/**
 * Default payout multipliers. A winning bet returns `stake * multiplier` in total
 * (the stake is included), so net profit is `stake * (multiplier - 1)`.
 *
 * These are defaults only: the admin panel may change them, and changes apply to
 * future rounds. They are never varied per player, per round or per balance.
 */
export interface ColourPayouts {
  colour: number;
  colourOnVioletDigit: number;
  violet: number;
  number: number;
  size: number;
}

export const DEFAULT_COLOUR_PAYOUTS: ColourPayouts = {
  colour: 2,
  colourOnVioletDigit: 1.5,
  violet: 4.5,
  number: 9,
  size: 1.96,
};

const VIOLET_DIGITS = new Set([0, 5]);

export function coloursForDigit(digit: number): Colour[] {
  if (digit === 0) return ['RED', 'VIOLET'];
  if (digit === 5) return ['GREEN', 'VIOLET'];
  return digit % 2 === 1 ? ['GREEN'] : ['RED'];
}

export function sizeForDigit(digit: number): Size {
  return digit <= 4 ? 'SMALL' : 'BIG';
}

export function describeDigit(digit: number): ColourResult {
  if (!Number.isInteger(digit) || digit < 0 || digit > 9) {
    throw new RangeError(`digit must be an integer 0-9, received ${digit}`);
  }
  return { digit, colours: coloursForDigit(digit), size: sizeForDigit(digit) };
}

/**
 * The round result: a digit 0-9 derived from the revealed seed and the period id.
 * Nothing about the players, their bets or their balances is an input.
 */
export function colourResult(seed: string, period: string): ColourResult {
  return describeDigit(unbiasedDigit(seed, period));
}

/**
 * Multiplier a pick earns against a digit. Returns 0 when the pick loses.
 */
export function colourMultiplier(
  pick: ColourPick,
  digit: number,
  payouts: ColourPayouts = DEFAULT_COLOUR_PAYOUTS,
): number {
  const { colours, size } = describeDigit(digit);
  switch (pick) {
    case 'GREEN':
    case 'RED':
      if (!colours.includes(pick)) return 0;
      return VIOLET_DIGITS.has(digit) ? payouts.colourOnVioletDigit : payouts.colour;
    case 'VIOLET':
      return colours.includes('VIOLET') ? payouts.violet : 0;
    case 'BIG':
    case 'SMALL':
      return pick === size ? payouts.size : 0;
    default:
      return Number(pick) === digit ? payouts.number : 0;
  }
}

/**
 * Payout in whole Rupees for a settled bet. Rounded down so the house never pays a
 * fraction of a coin out of thin air; 0 means the bet lost.
 */
export function colourPayout(
  pick: ColourPick,
  digit: number,
  stake: bigint,
  payouts: ColourPayouts = DEFAULT_COLOUR_PAYOUTS,
): bigint {
  const multiplier = colourMultiplier(pick, digit, payouts);
  if (multiplier === 0) return 0n;
  // Multipliers have at most two decimals; scale to integers to avoid float drift.
  const scaled = BigInt(Math.round(multiplier * 100));
  return (stake * scaled) / 100n;
}

export function kindForPick(pick: ColourPick): 'COLOUR' | 'NUMBER' | 'SIZE' {
  if (pick === 'GREEN' || pick === 'RED' || pick === 'VIOLET') return 'COLOUR';
  if (pick === 'BIG' || pick === 'SMALL') return 'SIZE';
  return 'NUMBER';
}

/** Theoretical return to player for one pick, used by tests and the admin rules screen. */
export function colourRtp(pick: ColourPick, payouts: ColourPayouts = DEFAULT_COLOUR_PAYOUTS): number {
  let total = 0;
  for (let digit = 0; digit <= 9; digit += 1) total += colourMultiplier(pick, digit, payouts);
  return total / 10;
}

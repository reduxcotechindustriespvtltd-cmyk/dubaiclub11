import { cardRank, shuffledDeck } from './cards.js';
import type { SeedTriple } from '../types.js';

/**
 * Hi-Lo: a card is turned over, and the bet is on what the next one off the same deck
 * does — comes in higher, comes in lower, or matches the rank.
 *
 * Both cards come off one shuffle, so the second is drawn from the 51 that are left
 * rather than from a fresh deck. That is what makes the chances exact and what makes the
 * hand recomputable: the whole deck order follows from the seeds.
 *
 * Ranks run ace low (0) to king (12), so an ace can only be matched or beaten and a king
 * can only be matched or undercut. A pick with no cards behind it is refused rather than
 * priced, because a zero chance has no honest multiplier.
 */
export const HILO_RTP = 0.99;

export type HiloPick = 'HIGHER' | 'LOWER' | 'SAME';

export interface HiloDeal {
  /** The card already face up when the bet is placed. */
  base: number;
  /** The card it is compared against. */
  next: number;
  outcome: HiloPick;
}

/** Cards left in the deck once the base card is face up. */
const REMAINING = 51;

/**
 * How many of the 51 remaining cards settle each pick, for a base card of this rank.
 * Three cards share any rank, and four sit at each of the ranks above and below.
 */
export function hiloOuts(baseRank: number, pick: HiloPick): number {
  if (!Number.isInteger(baseRank) || baseRank < 0 || baseRank > 12) {
    throw new RangeError('baseRank must be an integer 0-12');
  }
  switch (pick) {
    case 'HIGHER':
      return (12 - baseRank) * 4;
    case 'LOWER':
      return baseRank * 4;
    case 'SAME':
      return 3;
    default:
      throw new RangeError(`unknown pick ${String(pick)}`);
  }
}

export function hiloChance(baseRank: number, pick: HiloPick): number {
  return hiloOuts(baseRank, pick) / REMAINING;
}

/** Whether this pick is playable at all. A king has nothing above it, an ace nothing below. */
export function hiloIsPlayable(baseRank: number, pick: HiloPick): boolean {
  return hiloOuts(baseRank, pick) > 0;
}

/**
 * Quoted to four decimals. Hi-Lo offers bets as likely as 48 in 51, which price near
 * 1.05, and flooring those to two decimals costs more than the +/-0.5% this project
 * gates the return on. The same reason dice quotes four.
 */
export function hiloMultiplier(baseRank: number, pick: HiloPick, rtp = HILO_RTP): number {
  const chance = hiloChance(baseRank, pick);
  if (chance === 0) {
    throw new RangeError(`${pick} cannot be bet on a base rank of ${baseRank}`);
  }
  return Math.floor((rtp / chance) * 10_000) / 10_000;
}

export function hiloRtp(baseRank: number, pick: HiloPick, rtp = HILO_RTP): number {
  return hiloChance(baseRank, pick) * hiloMultiplier(baseRank, pick, rtp);
}

export function hiloDeal(seeds: SeedTriple): HiloDeal {
  const deck = shuffledDeck(seeds);
  const base = deck[0] as number;
  const next = deck[1] as number;
  const difference = cardRank(next) - cardRank(base);
  return {
    base,
    next,
    outcome: difference === 0 ? 'SAME' : difference > 0 ? 'HIGHER' : 'LOWER',
  };
}

export function hiloPayout(
  stake: bigint,
  baseRank: number,
  pick: HiloPick,
  outcome: HiloPick,
  rtp = HILO_RTP,
): bigint {
  // Priced first: an unplayable pick is an error whether or not it happened to land.
  const multiplier = hiloMultiplier(baseRank, pick, rtp);
  if (pick !== outcome) return 0n;
  return (stake * BigInt(Math.round(multiplier * 10_000))) / 10_000n;
}

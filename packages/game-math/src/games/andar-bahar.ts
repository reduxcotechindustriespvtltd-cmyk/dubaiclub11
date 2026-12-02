import { DECK_SIZE, cardRank, shuffledDeck } from './cards.js';
import type { SeedTriple } from '../types.js';

/**
 * Andar Bahar: one card is turned as the joker, then cards are dealt alternately to the
 * Andar side and the Bahar side until one of them matches the joker's rank. The side
 * that catches the match wins.
 *
 * Andar is dealt first, so it wins slightly more often than Bahar. Rather than hide that
 * behind the usual pair of hand-written payouts, both multipliers are derived from the
 * exact chance of each side winning, so a bet on either side returns the same RTP.
 */
export const ANDAR_BAHAR_RTP = 0.99;

export type AndarBaharSide = 'ANDAR' | 'BAHAR';

export interface AndarBaharDeal {
  joker: number;
  andar: number[];
  bahar: number[];
  winner: AndarBaharSide;
  /** How many cards were dealt before the match turned up. */
  cards: number;
}

/**
 * The exact chance each side wins.
 *
 * After the joker there are 51 unknown cards, three of which share its rank. The match
 * falls on deal `k` with probability (no match in the first k-1 deals) x (match now);
 * odd deals go to Andar. Computed rather than quoted so the figure can be checked.
 */
function sideChances(): Record<AndarBaharSide, number> {
  let noMatchYet = 1;
  let andar = 0;
  let bahar = 0;
  const unknown = DECK_SIZE - 1;
  const matches = 3;

  for (let deal = 1; deal <= unknown - matches + 1; deal += 1) {
    const remaining = unknown - (deal - 1);
    const hits = noMatchYet * (matches / remaining);
    if (deal % 2 === 1) andar += hits;
    else bahar += hits;
    noMatchYet *= (remaining - matches) / remaining;
  }

  return { ANDAR: andar, BAHAR: bahar };
}

const CHANCES = sideChances();

export function andarBaharChance(side: AndarBaharSide): number {
  const chance = CHANCES[side];
  if (chance === undefined) throw new RangeError(`unknown side ${side}`);
  return chance;
}

/** Rounded down, so the published figure is never more than the maths pays. */
export function andarBaharMultiplier(side: AndarBaharSide, rtp = ANDAR_BAHAR_RTP): number {
  return Math.floor((rtp / andarBaharChance(side)) * 100) / 100;
}

export function andarBaharRtp(side: AndarBaharSide, rtp = ANDAR_BAHAR_RTP): number {
  return andarBaharChance(side) * andarBaharMultiplier(side, rtp);
}

export function andarBaharDeal(seeds: SeedTriple): AndarBaharDeal {
  return andarBaharFromDeck(shuffledDeck(seeds));
}

/**
 * The deal itself, from a deck in a known order. Split out from the shuffle so the
 * rules can be checked against a deck somebody laid out by hand.
 */
export function andarBaharFromDeck(deck: number[]): AndarBaharDeal {
  const joker = deck[0] as number;
  const target = cardRank(joker);

  const andar: number[] = [];
  const bahar: number[] = [];

  for (let i = 1; i < deck.length; i += 1) {
    const card = deck[i] as number;
    const toAndar = i % 2 === 1;
    (toAndar ? andar : bahar).push(card);
    if (cardRank(card) === target) {
      return { joker, andar, bahar, winner: toAndar ? 'ANDAR' : 'BAHAR', cards: i };
    }
  }

  // A full deck always holds three more cards of the joker's rank, so this only
  // happens if a caller deals from a short one.
  throw new RangeError('this deck holds no card matching the joker');
}

export function andarBaharPayout(
  stake: bigint,
  side: AndarBaharSide,
  winner: AndarBaharSide,
  rtp = ANDAR_BAHAR_RTP,
): bigint {
  if (side !== winner) return 0n;
  return (stake * BigInt(Math.round(andarBaharMultiplier(side, rtp) * 100))) / 100n;
}

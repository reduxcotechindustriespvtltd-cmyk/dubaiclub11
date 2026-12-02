import { floatStream, shuffledIndexes } from '../fair/bytes.js';
import type { SeedTriple } from '../types.js';

/**
 * A 52-card deck, shared by the card games.
 *
 * A card is an index 0-51. Its rank is `card % 13` (0 = ace, 12 = king) and its suit is
 * `Math.floor(card / 13)` in the order spades, hearts, diamonds, clubs. The deck is
 * shuffled by the same Fisher-Yates the other originals use, so a deal can be recomputed
 * from the seeds alone.
 */
export const DECK_SIZE = 52;
export const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'] as const;
export const SUITS = ['S', 'H', 'D', 'C'] as const;

export type Rank = (typeof RANKS)[number];
export type Suit = (typeof SUITS)[number];

export function cardRank(card: number): number {
  return card % 13;
}

export function cardSuit(card: number): number {
  return Math.floor(card / 13);
}

/** `cardName(0)` is `AS`, the ace of spades. */
export function cardName(card: number): string {
  if (!Number.isInteger(card) || card < 0 || card >= DECK_SIZE) {
    throw new RangeError(`card must be an integer 0-${DECK_SIZE - 1}`);
  }
  return `${RANKS[cardRank(card)] as string}${SUITS[cardSuit(card)] as string}`;
}

/** The whole deck in the order the seeds dealt it. */
export function shuffledDeck(seeds: SeedTriple): number[] {
  const stream = floatStream(seeds.serverSeed, seeds.clientSeed, seeds.nonce);
  return shuffledIndexes(DECK_SIZE, stream);
}

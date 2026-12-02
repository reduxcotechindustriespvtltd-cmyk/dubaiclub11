import { cardRank, shuffledDeck } from './cards.js';
import type { SeedTriple } from '../types.js';

/**
 * Dragon Tiger: two cards off a shuffled deck, one to each side, higher rank wins and
 * equal ranks are a tie. Nothing is drawn after the bet is placed, so the hand is one
 * comparison and it is over.
 *
 * All three multipliers come from the exact chance of the outcome, so a tie — which a
 * casino usually pays short — returns the same as the two sides do here.
 */
export const DRAGON_TIGER_RTP = 0.99;

export type DragonTigerPick = 'DRAGON' | 'TIGER' | 'TIE';

export interface DragonTigerHand {
  dragon: number;
  tiger: number;
  winner: DragonTigerPick;
}

/** The second card ties with the first once in every 17 deals: 3 of the 51 left match it. */
const TIE_CHANCE = 3 / 51;

const CHANCES: Record<DragonTigerPick, number> = {
  DRAGON: (1 - TIE_CHANCE) / 2,
  TIGER: (1 - TIE_CHANCE) / 2,
  TIE: TIE_CHANCE,
};

export function dragonTigerChance(pick: DragonTigerPick): number {
  const chance = CHANCES[pick];
  if (chance === undefined) throw new RangeError(`unknown pick ${pick}`);
  return chance;
}

export function dragonTigerMultiplier(pick: DragonTigerPick, rtp = DRAGON_TIGER_RTP): number {
  return Math.floor((rtp / dragonTigerChance(pick)) * 100) / 100;
}

export function dragonTigerRtp(pick: DragonTigerPick, rtp = DRAGON_TIGER_RTP): number {
  return dragonTigerChance(pick) * dragonTigerMultiplier(pick, rtp);
}

export function dragonTigerDeal(seeds: SeedTriple): DragonTigerHand {
  const deck = shuffledDeck(seeds);
  const dragon = deck[0] as number;
  const tiger = deck[1] as number;
  const difference = cardRank(dragon) - cardRank(tiger);
  return {
    dragon,
    tiger,
    winner: difference === 0 ? 'TIE' : difference > 0 ? 'DRAGON' : 'TIGER',
  };
}

export function dragonTigerPayout(
  stake: bigint,
  pick: DragonTigerPick,
  winner: DragonTigerPick,
  rtp = DRAGON_TIGER_RTP,
): bigint {
  if (pick !== winner) return 0n;
  return (stake * BigInt(Math.round(dragonTigerMultiplier(pick, rtp) * 100))) / 100n;
}

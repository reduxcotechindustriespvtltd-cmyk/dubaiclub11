import { byteStream, unbiasedInt } from '../fair/bytes.js';
import type { SeedTriple } from '../types.js';

/**
 * European roulette: a single zero and 36 numbers, so every pocket comes up once in
 * thirty-seven spins and every bet pays 36/37 of what a fair game would — the published
 * 2.70% house edge, the same on a single number as on red.
 *
 * Several chips can ride on one spin. Each is settled on its own and the stake for the
 * round is simply their total, so nothing about one chip changes what another pays.
 */
export const ROULETTE_POCKETS = 37;
export const ROULETTE_RTP = 36 / 37;
export const ROULETTE_MAX_BETS = 12;

export const ROULETTE_RED = Object.freeze([
  1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36,
]);

/** The wheel in the order its pockets are laid out, for the artwork and the animation. */
export const ROULETTE_WHEEL = Object.freeze([
  0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14,
  31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26,
]);

export type RouletteBetType =
  'STRAIGHT' | 'RED' | 'BLACK' | 'ODD' | 'EVEN' | 'LOW' | 'HIGH' | 'DOZEN' | 'COLUMN';

export interface RouletteBet {
  type: RouletteBetType;
  /** The number for a straight bet, or which dozen or column (1-3). Unused otherwise. */
  selection?: number;
  amount: bigint;
}

/** How many pockets each bet covers; the multiplier follows from it. */
export function rouletteCoverage(bet: RouletteBet): number {
  switch (bet.type) {
    case 'STRAIGHT':
      return 1;
    case 'DOZEN':
    case 'COLUMN':
      return 12;
    default:
      return 18;
  }
}

/**
 * What a bet pays, at a given return.
 *
 * The wheel's own return is structural: one zero among thirty-seven pockets is where
 * 36/37 comes from, and the only ways to move it are to add pockets — which makes it a
 * different game — or to pay less on a win. This takes the second route, so a straight
 * bet pays 36x at the wheel's natural return and less at a configured one. The table
 * published on screen calls this same function, so what a player reads is what they are
 * paid from.
 */
export function rouletteMultiplier(bet: RouletteBet, rtp = ROULETTE_RTP): number {
  return Math.floor((rtp / (rouletteCoverage(bet) / ROULETTE_POCKETS)) * 100) / 100;
}

export function isRed(pocket: number): boolean {
  return ROULETTE_RED.includes(pocket);
}

export function assertRouletteBet(bet: RouletteBet): void {
  const { type, selection } = bet;
  if (type === 'STRAIGHT') {
    if (!Number.isInteger(selection) || (selection as number) < 0 || (selection as number) > 36) {
      throw new RangeError('a straight bet must name a pocket 0-36');
    }
    return;
  }
  if (type === 'DOZEN' || type === 'COLUMN') {
    if (selection !== 1 && selection !== 2 && selection !== 3) {
      throw new RangeError(`a ${type.toLowerCase()} bet must name 1, 2 or 3`);
    }
  }
}

export function rouletteWins(bet: RouletteBet, pocket: number): boolean {
  assertRouletteBet(bet);
  if (bet.type === 'STRAIGHT') return pocket === bet.selection;
  // Zero loses every outside bet; that single pocket is the whole house edge.
  if (pocket === 0) return false;

  switch (bet.type) {
    case 'RED':
      return isRed(pocket);
    case 'BLACK':
      return !isRed(pocket);
    case 'ODD':
      return pocket % 2 === 1;
    case 'EVEN':
      return pocket % 2 === 0;
    case 'LOW':
      return pocket <= 18;
    case 'HIGH':
      return pocket >= 19;
    case 'DOZEN':
      return Math.ceil(pocket / 12) === bet.selection;
    case 'COLUMN':
      return ((pocket - 1) % 3) + 1 === bet.selection;
    default:
      throw new RangeError(`unknown roulette bet ${String(bet.type)}`);
  }
}

export function rouletteSpin(seeds: SeedTriple): number {
  return unbiasedInt(byteStream(seeds.serverSeed, seeds.clientSeed, seeds.nonce), ROULETTE_POCKETS);
}

export function rouletteBetPayout(bet: RouletteBet, pocket: number, rtp = ROULETTE_RTP): bigint {
  if (!rouletteWins(bet, pocket)) return 0n;
  return (bet.amount * BigInt(Math.round(rouletteMultiplier(bet, rtp) * 100))) / 100n;
}

/** What the whole round pays, and which chips won it. */
export function roulettePayout(
  bets: RouletteBet[],
  pocket: number,
  rtp = ROULETTE_RTP,
): { payout: bigint; won: boolean[] } {
  const won = bets.map((bet) => rouletteWins(bet, pocket));
  const payout = bets.reduce((total, bet) => total + rouletteBetPayout(bet, pocket, rtp), 0n);
  return { payout, won };
}

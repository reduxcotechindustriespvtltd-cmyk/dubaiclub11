import { byteStream, unbiasedInt } from '../fair/bytes.js';
import type { SeedTriple } from '../types.js';

/**
 * Lucky 7 Up-Down: two dice, and a bet on where their total lands. Under seven and over
 * seven each cover fifteen of the thirty-six totals; seven itself covers six. Every
 * multiplier is the configured return divided by the chance of the bet, so no side of
 * the table is a better deal than another.
 */
export const LUCKY7_RTP = 0.99;

export type Lucky7Pick = 'DOWN' | 'SEVEN' | 'UP';

/** Totals out of 36 that each pick covers. */
const COMBINATIONS: Record<Lucky7Pick, number> = { DOWN: 15, SEVEN: 6, UP: 15 };

export function lucky7Chance(pick: Lucky7Pick): number {
  const combinations = COMBINATIONS[pick];
  if (combinations === undefined) throw new RangeError(`unknown pick ${pick}`);
  return combinations / 36;
}

export function lucky7Multiplier(pick: Lucky7Pick, rtp = LUCKY7_RTP): number {
  return Math.floor((rtp / lucky7Chance(pick)) * 100) / 100;
}

export function lucky7Rtp(pick: Lucky7Pick, rtp = LUCKY7_RTP): number {
  return lucky7Chance(pick) * lucky7Multiplier(pick, rtp);
}

/** The two dice, each drawn without modulo bias. */
export function lucky7Roll(seeds: SeedTriple): [number, number] {
  const stream = byteStream(seeds.serverSeed, seeds.clientSeed, seeds.nonce);
  return [unbiasedInt(stream, 6) + 1, unbiasedInt(stream, 6) + 1];
}

export function lucky7Outcome(total: number): Lucky7Pick {
  if (total < 7) return 'DOWN';
  if (total > 7) return 'UP';
  return 'SEVEN';
}

export function lucky7Payout(
  stake: bigint,
  pick: Lucky7Pick,
  total: number,
  rtp = LUCKY7_RTP,
): bigint {
  if (lucky7Outcome(total) !== pick) return 0n;
  return (stake * BigInt(Math.round(lucky7Multiplier(pick, rtp) * 100))) / 100n;
}

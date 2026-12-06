import { floatStream } from '../fair/bytes.js';
import type { SeedTriple } from '../types.js';

/**
 * Coin Flip: call a side, choose how many flips in a row have to come up that way, and
 * every one of them must land for the bet to pay.
 *
 * The whole round is one request — there is nothing to cash out of and no clock to
 * settle — which is why this is the cheapest game here to run at scale. A streak of n
 * lands with chance 1/2^n, so the multiplier doubles with each flip added and the
 * configured return is the same at every length.
 */
export const COINFLIP_RTP = 0.99;

export const MAX_STREAK = 12;

export type Rupeeside = 'HEADS' | 'TAILS';

export interface CoinflipResult {
  /** Every flip of the round, in order, whether or not the streak survived. */
  flips: Rupeeside[];
  /** How many flips matched the call before the first one that did not. */
  matched: number;
  won: boolean;
}

function assertStreak(streak: number): void {
  if (!Number.isInteger(streak) || streak < 1 || streak > MAX_STREAK) {
    throw new RangeError(`streak must be an integer 1-${MAX_STREAK}`);
  }
}

export function coinflipChance(streak: number): number {
  assertStreak(streak);
  return 0.5 ** streak;
}

export function coinflipMultiplier(streak: number, rtp = COINFLIP_RTP): number {
  return Math.floor((rtp / coinflipChance(streak)) * 100) / 100;
}

export function coinflipRtp(streak: number, rtp = COINFLIP_RTP): number {
  return coinflipChance(streak) * coinflipMultiplier(streak, rtp);
}

/**
 * Flips the whole streak, not just up to the first miss. Showing every flip costs
 * nothing and means the player can check the published seeds against what they saw.
 */
export function coinflipFlip(seeds: SeedTriple, call: Rupeeside, streak: number): CoinflipResult {
  assertStreak(streak);
  const stream = floatStream(seeds.serverSeed, seeds.clientSeed, seeds.nonce);
  const flips: Rupeeside[] = [];
  for (let i = 0; i < streak; i += 1) {
    flips.push((stream.next().value as number) < 0.5 ? 'HEADS' : 'TAILS');
  }
  let matched = 0;
  while (matched < flips.length && flips[matched] === call) matched += 1;
  return { flips, matched, won: matched === streak };
}

export function coinflipPayout(
  stake: bigint,
  streak: number,
  result: CoinflipResult,
  rtp = COINFLIP_RTP,
): bigint {
  const multiplier = coinflipMultiplier(streak, rtp);
  if (!result.won) return 0n;
  return (stake * BigInt(Math.round(multiplier * 100))) / 100n;
}

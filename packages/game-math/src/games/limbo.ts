import { floats } from '../fair/bytes.js';
import type { SeedTriple } from '../types.js';

/**
 * Limbo: a random multiplier is drawn; the bet wins when it reaches the player's target.
 * The draw is RTP / u for a uniform u, which gives P(result >= m) = RTP / m — so every
 * target has the same return.
 */
export const LIMBO_RTP = 0.99;
export const LIMBO_MIN_TARGET = 1.01;
export const LIMBO_MAX_TARGET = 1_000_000;

export function limboResult(seeds: SeedTriple, rtp = LIMBO_RTP): number {
  const [value] = floats(seeds.serverSeed, seeds.clientSeed, seeds.nonce, 1);
  // Shift off zero so the draw can never be infinite.
  const uniform = ((value as number) * 2 ** 32 + 1) / (2 ** 32 + 1);
  const raw = rtp / uniform;
  return Math.min(LIMBO_MAX_TARGET, Math.max(1, Math.floor(raw * 100) / 100));
}

export function assertLimboTarget(target: number): void {
  if (target < LIMBO_MIN_TARGET || target > LIMBO_MAX_TARGET) {
    throw new RangeError(`limbo target must be between ${LIMBO_MIN_TARGET} and ${LIMBO_MAX_TARGET}`);
  }
}

export function limboPayout(stake: bigint, result: number, target: number): bigint {
  assertLimboTarget(target);
  if (result < target) return 0n;
  const scaled = BigInt(Math.round(target * 100));
  return (stake * scaled) / 100n;
}

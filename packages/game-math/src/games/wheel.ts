import { floats } from '../fair/bytes.js';
import type { SeedTriple } from '../types.js';

/**
 * The invite wheel.
 *
 * A spin is earned, never bought, so there is no stake and no return to configure — what
 * matters is that the segment is decided by the same published algorithm as every other
 * game here, and that nobody can tilt it. The draw is one uniform float mapped onto the
 * segments by weight, so a player with the revealed seed can recompute which segment the
 * wheel stopped on.
 *
 * Weights are global. There is no parameter here for a player, a balance or a history,
 * so no caller can make one person's wheel land differently from another's.
 */
export interface WheelSegment {
  /** Coins this segment pays. Zero is allowed: a wheel may hold a blank. */
  coins: number;
  /** Relative chance. Any positive number; they do not have to add to anything. */
  weight: number;
  label?: string;
}

export const DEFAULT_WHEEL: readonly WheelSegment[] = [
  { coins: 50, weight: 30, label: '50' },
  { coins: 100, weight: 24, label: '100' },
  { coins: 150, weight: 18, label: '150' },
  { coins: 250, weight: 12, label: '250' },
  { coins: 500, weight: 9, label: '500' },
  { coins: 1_000, weight: 5, label: '1,000' },
  { coins: 2_500, weight: 1.5, label: '2,500' },
  { coins: 5_000, weight: 0.5, label: '5,000' },
];

export function assertWheel(segments: readonly WheelSegment[]): void {
  if (segments.length < 2) {
    throw new RangeError('a wheel needs at least two segments');
  }
  for (const segment of segments) {
    if (!Number.isFinite(segment.coins) || segment.coins < 0 || !Number.isInteger(segment.coins)) {
      throw new RangeError('a segment pays a whole number of coins, and never a negative one');
    }
    if (!Number.isFinite(segment.weight) || segment.weight <= 0) {
      throw new RangeError('a segment weight must be a positive number');
    }
  }
}

/** Which segment the wheel stops on. */
export function wheelSpin(
  seeds: SeedTriple,
  segments: readonly WheelSegment[] = DEFAULT_WHEEL,
): number {
  assertWheel(segments);

  const total = segments.reduce((sum, segment) => sum + segment.weight, 0);
  // floatStream yields a uniform in [0, 1); scale it across the total weight.
  const [value] = floats(seeds.serverSeed, seeds.clientSeed, seeds.nonce, 1);
  const point = (value as number) * total;

  // The last segment is the fall-through rather than a case of its own, so there is no
  // branch here that only floating-point drift could reach — the final slice simply
  // takes whatever is left of the range, drift included.
  let walked = 0;
  let index = 0;
  for (; index < segments.length - 1; index += 1) {
    walked += (segments[index] as WheelSegment).weight;
    if (point < walked) break;
  }
  return index;
}

export function wheelPrize(
  seeds: SeedTriple,
  segments: readonly WheelSegment[] = DEFAULT_WHEEL,
): { index: number; coins: bigint } {
  const index = wheelSpin(seeds, segments);
  return { index, coins: BigInt((segments[index] as WheelSegment).coins) };
}

/** What a spin is worth on average, which is what the admin screen needs to show. */
export function wheelExpectedCoins(segments: readonly WheelSegment[] = DEFAULT_WHEEL): number {
  assertWheel(segments);
  const total = segments.reduce((sum, segment) => sum + segment.weight, 0);
  return segments.reduce((sum, segment) => sum + (segment.weight / total) * segment.coins, 0);
}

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
  /** Rupees this segment pays. Zero is allowed: a wheel may hold a blank. */
  Rupees: number;
  /** Relative chance. Any positive number; they do not have to add to anything. */
  weight: number;
  label?: string;
}

/**
 * The eight wedges, in the order they sit on the wheel.
 *
 * Weights are out of 100, so each one reads directly as a percentage chance. The top
 * prize is deliberately the rarest by a wide margin: it is the figure the wheel
 * advertises, and a jackpot that lands often is not a jackpot, it is a payroll. Every
 * figure shown anywhere on the site is taken from this table rather than written out
 * again, so the wheel cannot advertise a prize it does not actually carry.
 */
export const DEFAULT_WHEEL: readonly WheelSegment[] = [
  { Rupees: 500, weight: 0.3, label: '500' },
  { Rupees: 80, weight: 1.7, label: '80' },
  { Rupees: 20, weight: 13, label: '20' },
  { Rupees: 30, weight: 8, label: '30' },
  { Rupees: 50, weight: 4, label: '50' },
  { Rupees: 10, weight: 18, label: '10' },
  { Rupees: 5, weight: 30, label: '5' },
  { Rupees: 10, weight: 25, label: '10' },
];

export function assertWheel(segments: readonly WheelSegment[]): void {
  if (segments.length < 2) {
    throw new RangeError('a wheel needs at least two segments');
  }
  for (const segment of segments) {
    if (
      !Number.isFinite(segment.Rupees) ||
      segment.Rupees < 0 ||
      !Number.isInteger(segment.Rupees)
    ) {
      throw new RangeError('a segment pays a whole number of Rupees, and never a negative one');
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
): { index: number; Rupees: bigint } {
  const index = wheelSpin(seeds, segments);
  return { index, Rupees: BigInt((segments[index] as WheelSegment).Rupees) };
}

/** What a spin is worth on average, which is what the admin screen needs to show. */
export function wheelExpectedRupees(segments: readonly WheelSegment[] = DEFAULT_WHEEL): number {
  assertWheel(segments);
  const total = segments.reduce((sum, segment) => sum + segment.weight, 0);
  return segments.reduce((sum, segment) => sum + (segment.weight / total) * segment.Rupees, 0);
}

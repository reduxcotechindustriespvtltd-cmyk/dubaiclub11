import { describe, expect, it } from 'vitest';
import {
  DEFAULT_WHEEL,
  assertWheel,
  wheelExpectedRupees,
  wheelPrize,
  wheelSpin,
  type WheelSegment,
} from '../src/games/wheel.js';

const seeds = (nonce: number) => ({
  serverSeed: 'f'.repeat(64),
  clientSeed: 'player-seed',
  nonce,
});

describe('wheel', () => {
  it('is deterministic for the same seeds', () => {
    expect(wheelSpin(seeds(1))).toBe(wheelSpin(seeds(1)));
    expect(wheelPrize(seeds(7))).toEqual(wheelPrize(seeds(7)));
  });

  it('only ever lands on a real segment', () => {
    for (let nonce = 0; nonce < 500; nonce += 1) {
      const index = wheelSpin(seeds(nonce));
      expect(index).toBeGreaterThanOrEqual(0);
      expect(index).toBeLessThan(DEFAULT_WHEEL.length);
    }
  });

  it('pays what the segment it landed on says', () => {
    for (let nonce = 0; nonce < 50; nonce += 1) {
      const { index, Rupees } = wheelPrize(seeds(nonce));
      expect(Rupees).toBe(BigInt((DEFAULT_WHEEL[index] as WheelSegment).Rupees));
    }
  });

  it('lands on every segment in proportion to its weight', () => {
    const wheel: WheelSegment[] = [
      { Rupees: 10, weight: 3 },
      { Rupees: 20, weight: 1 },
    ];
    const counts = [0, 0];
    const spins = 20_000;
    for (let nonce = 0; nonce < spins; nonce += 1) counts[wheelSpin(seeds(nonce), wheel)] += 1;

    // Three to one, within the noise of twenty thousand spins.
    expect(counts[0] / spins).toBeGreaterThan(0.73);
    expect(counts[0] / spins).toBeLessThan(0.77);
  });

  it('gives a different result for a different nonce', () => {
    const results = new Set(Array.from({ length: 40 }, (_, nonce) => wheelSpin(seeds(nonce))));
    expect(results.size).toBeGreaterThan(1);
  });

  it('refuses a wheel that is not a wheel', () => {
    expect(() => assertWheel([{ Rupees: 10, weight: 1 }])).toThrow(/at least two/);
    expect(() => assertWheel([{ Rupees: -1, weight: 1 }, { Rupees: 2, weight: 1 }])).toThrow(/never a negative/);
    expect(() => assertWheel([{ Rupees: 1.5, weight: 1 }, { Rupees: 2, weight: 1 }])).toThrow(/whole number/);
    expect(() => assertWheel([{ Rupees: 1, weight: 0 }, { Rupees: 2, weight: 1 }])).toThrow(/positive/);
    expect(() => assertWheel([{ Rupees: 1, weight: Number.NaN }, { Rupees: 2, weight: 1 }])).toThrow(/positive/);
    expect(() => assertWheel([{ Rupees: Number.POSITIVE_INFINITY, weight: 1 }, { Rupees: 2, weight: 1 }])).toThrow(
      /whole number/,
    );
    expect(() => wheelSpin(seeds(1), [{ Rupees: 1, weight: 1 }])).toThrow(/at least two/);
  });

  it('allows a blank segment', () => {
    const wheel: WheelSegment[] = [
      { Rupees: 0, weight: 1 },
      { Rupees: 100, weight: 1 },
    ];
    expect(() => assertWheel(wheel)).not.toThrow();
    expect(wheelExpectedRupees(wheel)).toBe(50);
  });

  it('reports what a spin is worth on average', () => {
    const wheel: WheelSegment[] = [
      { Rupees: 100, weight: 3 },
      { Rupees: 500, weight: 1 },
    ];
    expect(wheelExpectedRupees(wheel)).toBe(200);
    expect(wheelExpectedRupees()).toBeGreaterThan(0);
  });
});

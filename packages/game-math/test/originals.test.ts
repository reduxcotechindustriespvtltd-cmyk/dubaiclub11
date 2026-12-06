import { describe, expect, it } from 'vitest';
import {
  CRASH_BET_WINDOW_SECONDS,
  crashPayout,
  crashPoint,
  crashRtp,
  multiplierAt,
  resolveAutoCashOut,
  timeAtMultiplier,
} from '../src/games/crash.js';
import {
  diceMultiplier,
  dicePayout,
  diceRoll,
  diceWinChance,
  diceWins,
} from '../src/games/dice.js';
import {
  LIMBO_MAX_TARGET,
  assertLimboTarget,
  limboPayout,
  limboResult,
} from '../src/games/limbo.js';
import {
  assertMineCount,
  minePositions,
  minesLadder,
  minesMultiplier,
  minesPayout,
} from '../src/games/mines.js';
import {
  plinkoBucket,
  plinkoPath,
  plinkoPayout,
  plinkoRtp,
  plinkoTable,
} from '../src/games/plinko.js';
import {
  KENO_MAX_MULTIPLIER,
  kenoDraw,
  kenoHits,
  kenoPayingThreshold,
  kenoPayout,
  kenoRtp,
  kenoTable,
} from '../src/games/keno.js';
import {
  binomialPmf,
  combinations,
  hypergeometric,
  round2,
} from '../src/util/combinatorics.js';

const SEEDS = { serverSeed: 'a'.repeat(64), clientSeed: 'player-one', nonce: 1 };
const seedsAt = (nonce: number) => ({ ...SEEDS, nonce });

describe('combinatorics', () => {
  it('computes exact binomial coefficients', () => {
    expect(combinations(25, 3)).toBe(2300);
    expect(combinations(40, 10)).toBe(847_660_528);
    expect(combinations(5, 0)).toBe(1);
    expect(combinations(5, 6)).toBe(0);
    expect(combinations(5, -1)).toBe(0);
  });

  it('gives a hypergeometric distribution that sums to one', () => {
    const total = Array.from({ length: 11 }, (_, h) => hypergeometric(40, 10, 10, h)).reduce(
      (a, b) => a + b,
      0,
    );
    expect(total).toBeCloseTo(1, 10);
  });

  it('gives a binomial distribution that sums to one', () => {
    const total = Array.from({ length: 17 }, (_, k) => binomialPmf(16, k)).reduce((a, b) => a + b, 0);
    expect(total).toBeCloseTo(1, 10);
  });

  it('rounds to two decimals', () => {
    expect(round2(1.2345)).toBe(1.23);
    expect(round2(1.236)).toBe(1.24);
    expect(round2(2)).toBe(2);
  });
});

describe('crash', () => {
  it('starts at 1.00x and grows monotonically', () => {
    expect(multiplierAt(0)).toBe(1);
    expect(multiplierAt(-10)).toBe(1);
    let previous = 1;
    for (let ms = 0; ms <= 30_000; ms += 250) {
      const current = multiplierAt(ms);
      expect(current).toBeGreaterThanOrEqual(previous);
      previous = current;
    }
  });

  it('inverts the growth curve', () => {
    expect(timeAtMultiplier(1)).toBe(0);
    for (const target of [1.5, 2, 10]) {
      expect(multiplierAt(timeAtMultiplier(target))).toBeCloseTo(target, 1);
    }
  });

  it('opens a six second betting window', () => {
    expect(CRASH_BET_WINDOW_SECONDS).toBe(6);
  });

  it('pays a cash-out taken below the crash point and nothing above it', () => {
    expect(crashPayout(100n, 2.5, { multiplier: 2, atMs: 1000 })).toBe(200n);
    expect(crashPayout(100n, 2.5, { multiplier: 2.5, atMs: 1000 })).toBe(250n);
    expect(crashPayout(100n, 2.5, { multiplier: 2.51, atMs: 1000 })).toBe(0n);
    expect(crashPayout(100n, 2.5, null)).toBe(0n);
  });

  it('resolves auto cash-outs only when the round reaches the target', () => {
    expect(resolveAutoCashOut(2, 3)).toEqual({ multiplier: 2, atMs: timeAtMultiplier(2) });
    expect(resolveAutoCashOut(5, 3)).toBeNull();
  });

  it('derives the crash point from the round hash alone', () => {
    expect(crashPoint('0'.repeat(64), 'public-salt')).toBe(2.64);
  });

  it('returns the same house edge at every target', () => {
    // 100/101: the published one-in-101 instant bust and nothing else.
    for (const target of [1.01, 1.2, 2, 50, 1000]) {
      expect(crashRtp(target)).toBeCloseTo(100 / 101, 12);
    }
  });
});

describe('dice', () => {
  it('rolls a stable value in 0.00-99.99', () => {
    expect(diceRoll(SEEDS)).toBe(62.15);
    for (let nonce = 0; nonce < 200; nonce += 1) {
      const roll = diceRoll(seedsAt(nonce));
      expect(roll).toBeGreaterThanOrEqual(0);
      expect(roll).toBeLessThanOrEqual(99.99);
    }
  });

  it('prices the multiplier from the win chance', () => {
    expect(diceWinChance(50, 'UNDER')).toBe(50);
    expect(diceWinChance(50, 'OVER')).toBe(49.99);
    expect(diceMultiplier(50, 'UNDER')).toBe(1.98);
    expect(diceMultiplier(2, 'UNDER')).toBe(49.5);
  });

  it('refuses targets outside the allowed chance range', () => {
    expect(() => diceWinChance(0, 'UNDER')).toThrow(RangeError);
    expect(() => diceWinChance(99, 'UNDER')).toThrow(RangeError);
    expect(() => diceWinChance(99.99, 'OVER')).toThrow(RangeError);
  });

  it('settles a bet in whole Rupees', () => {
    expect(diceWins(10, 50, 'UNDER')).toBe(true);
    expect(diceWins(60, 50, 'UNDER')).toBe(false);
    expect(diceWins(60, 50, 'OVER')).toBe(true);
    expect(dicePayout(100n, 10, 50, 'UNDER')).toBe(198n);
    expect(dicePayout(100n, 60, 50, 'UNDER')).toBe(0n);
  });

  it('returns 99% over a large sample', () => {
    let staked = 0n;
    let returned = 0n;
    for (let nonce = 0; nonce < 60_000; nonce += 1) {
      staked += 100n;
      returned += dicePayout(100n, diceRoll(seedsAt(nonce)), 50, 'UNDER');
    }
    expect(Number(returned) / Number(staked)).toBeCloseTo(0.99, 1);
  });
});

describe('limbo', () => {
  it('draws a stable result of at least 1.00', () => {
    expect(limboResult(SEEDS)).toBe(1.59);
    for (let nonce = 0; nonce < 500; nonce += 1) {
      expect(limboResult(seedsAt(nonce))).toBeGreaterThanOrEqual(1);
    }
  });

  it('caps the draw so a payout can never be unbounded', () => {
    expect(limboResult(SEEDS)).toBeLessThanOrEqual(LIMBO_MAX_TARGET);
  });

  it('pays the target when the draw reaches it', () => {
    expect(limboPayout(100n, 2.5, 2)).toBe(200n);
    expect(limboPayout(100n, 1.99, 2)).toBe(0n);
  });

  it('rejects targets outside the allowed range', () => {
    expect(() => assertLimboTarget(1)).toThrow(RangeError);
    expect(() => assertLimboTarget(LIMBO_MAX_TARGET + 1)).toThrow(RangeError);
  });

  it('matches P(result >= m) = 0.99 / m', () => {
    const trials = 60_000;
    for (const target of [2, 10]) {
      let wins = 0;
      for (let nonce = 0; nonce < trials; nonce += 1) {
        if (limboResult(seedsAt(nonce)) >= target) wins += 1;
      }
      expect(wins / trials).toBeCloseTo(0.99 / target, 2);
    }
  });
});

describe('mines', () => {
  it('places the requested number of mines on distinct tiles', () => {
    const positions = minePositions(SEEDS, 3);
    expect(positions).toEqual([3, 4, 7]);
    for (const mines of [1, 5, 12, 24]) {
      const layout = minePositions(SEEDS, mines);
      expect(new Set(layout).size).toBe(mines);
      expect(Math.max(...layout)).toBeLessThan(25);
      expect(Math.min(...layout)).toBeGreaterThanOrEqual(0);
    }
  });

  it('fixes the layout before the first click', () => {
    expect(minePositions(SEEDS, 5)).toEqual(minePositions(SEEDS, 5));
  });

  it('rejects impossible mine counts', () => {
    expect(() => assertMineCount(0)).toThrow(RangeError);
    expect(() => assertMineCount(25)).toThrow(RangeError);
    expect(() => assertMineCount(2.5)).toThrow(RangeError);
  });

  it('prices each safe tile as the reciprocal survival chance', () => {
    expect(minesMultiplier(3, 0)).toBe(1);
    expect(minesMultiplier(3, 1)).toBe(1.13);
    expect(minesMultiplier(24, 1)).toBe(24.75);
    expect(() => minesMultiplier(3, 23)).toThrow(RangeError);
    expect(() => minesMultiplier(3, -1)).toThrow(RangeError);
  });

  it('builds a strictly rising cash-out ladder', () => {
    const ladder = minesLadder(5);
    expect(ladder).toHaveLength(20);
    ladder.forEach((m, i) => {
      if (i > 0) expect(m).toBeGreaterThan(ladder[i - 1] as number);
    });
  });

  it('returns 99% at every cash-out depth', () => {
    for (const mines of [1, 3, 10, 24]) {
      const safe = 25 - mines;
      for (let revealed = 1; revealed <= safe; revealed += 1) {
        let survival = 1;
        for (let i = 0; i < revealed; i += 1) survival *= (safe - i) / (25 - i);
        expect(survival * minesMultiplier(mines, revealed)).toBeCloseTo(0.99, 1);
      }
    }
  });

  it('pays nothing once a mine is hit', () => {
    expect(minesPayout(100n, 3, 4, false)).toBe(minesPayout(100n, 3, 4, false));
    expect(minesPayout(100n, 3, 4, true)).toBe(0n);
    expect(minesPayout(100n, 24, 1, false)).toBe(2475n);
  });
});

describe('plinko', () => {
  it('drops the ball along a reproducible path', () => {
    const path = plinkoPath(SEEDS, 8);
    expect(path).toEqual([true, false, true, false, true, true, true, true]);
    expect(plinkoBucket(path)).toBe(6);
  });

  it('rejects unsupported row counts', () => {
    expect(() => plinkoPath(SEEDS, 7)).toThrow(RangeError);
    expect(() => plinkoTable(17, 'LOW')).toThrow(RangeError);
  });

  it('builds a symmetric table with the lowest multiplier in the centre', () => {
    for (const rows of [8, 12, 16]) {
      for (const risk of ['LOW', 'MEDIUM', 'HIGH'] as const) {
        const table = plinkoTable(rows, risk);
        expect(table).toHaveLength(rows + 1);
        expect(table).toEqual([...table].reverse());
        const centre = table[rows / 2] as number;
        expect(Math.min(...table)).toBe(centre);
      }
    }
  });

  it('gets steeper as the risk rises', () => {
    const low = plinkoTable(16, 'LOW')[0] as number;
    const medium = plinkoTable(16, 'MEDIUM')[0] as number;
    const high = plinkoTable(16, 'HIGH')[0] as number;
    expect(medium).toBeGreaterThan(low);
    expect(high).toBeGreaterThan(medium);
  });

  it('returns the configured RTP within half a percent for every table', () => {
    for (let rows = 8; rows <= 16; rows += 1) {
      for (const risk of ['LOW', 'MEDIUM', 'HIGH'] as const) {
        expect(Math.abs(plinkoRtp(rows, risk) - 0.99)).toBeLessThan(0.005);
      }
    }
  });

  it('settles a bucket in whole Rupees', () => {
    expect(plinkoPayout(100n, 4, 8, 'MEDIUM')).toBe(37n);
    expect(() => plinkoPayout(100n, 9, 8, 'MEDIUM')).toThrow(RangeError);
  });
});

describe('keno', () => {
  it('draws ten distinct numbers from 1-40', () => {
    expect(kenoDraw(SEEDS)).toEqual([2, 8, 9, 11, 13, 19, 21, 26, 28, 31]);
    for (let nonce = 0; nonce < 100; nonce += 1) {
      const draw = kenoDraw(seedsAt(nonce));
      expect(new Set(draw).size).toBe(10);
      expect(Math.min(...draw)).toBeGreaterThanOrEqual(1);
      expect(Math.max(...draw)).toBeLessThanOrEqual(40);
    }
  });

  it('counts hits against the draw', () => {
    expect(kenoHits([2, 8, 40], [2, 8, 9, 11, 13, 19, 21, 26, 28, 31])).toBe(2);
  });

  it('sets a paying threshold that rises with the pick count', () => {
    expect(kenoPayingThreshold(1)).toBe(1);
    expect(kenoPayingThreshold(2)).toBe(2);
    expect(kenoPayingThreshold(10)).toBe(5);
    expect(() => kenoPayingThreshold(11)).toThrow(RangeError);
    expect(() => kenoPayingThreshold(0)).toThrow(RangeError);
  });

  it('pays nothing below the threshold and rises above it', () => {
    const table = kenoTable(10, 'CLASSIC');
    for (let hits = 0; hits < 5; hits += 1) expect(table[hits]).toBe(0);
    for (let hits = 6; hits <= 10; hits += 1) {
      expect(table[hits] as number).toBeGreaterThanOrEqual(table[hits - 1] as number);
    }
  });

  it('caps any single multiplier so the maximum exposure is bounded', () => {
    for (const risk of ['LOW', 'CLASSIC', 'MEDIUM', 'HIGH'] as const) {
      for (let picks = 1; picks <= 10; picks += 1) {
        expect(Math.max(...kenoTable(picks, risk))).toBeLessThanOrEqual(KENO_MAX_MULTIPLIER);
      }
    }
  });

  it('returns the configured RTP within half a percent for every table', () => {
    for (const risk of ['LOW', 'CLASSIC', 'MEDIUM', 'HIGH'] as const) {
      for (let picks = 1; picks <= 10; picks += 1) {
        expect(Math.abs(kenoRtp(picks, risk) - 0.99)).toBeLessThan(0.005);
      }
    }
  });

  it('falls back to the cap when the ceiling is below every fair multiplier', () => {
    const table = kenoTable(10, 'HIGH', 0.99, 1);
    expect(Math.max(...table)).toBe(1);
    expect(table.slice(0, kenoPayingThreshold(10))).toEqual([0, 0, 0, 0, 0]);
  });

  it('settles a ticket in whole Rupees', () => {
    const draw = kenoDraw(SEEDS);
    expect(kenoPayout(100n, [2], draw, 'CLASSIC')).toBe(396n);
    expect(kenoPayout(100n, [1], draw, 'CLASSIC')).toBe(0n);
  });
});

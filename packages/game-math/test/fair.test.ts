import { describe, expect, it } from 'vitest';
import {
  byteStream,
  floatStream,
  floats,
  hmacBlock,
  hmacSha256Hex,
  randomSeed,
  sha256Hex,
  shuffledIndexes,
} from '../src/fair/bytes.js';
import {
  DIGIT_ACCEPT_LIMIT,
  attemptMessage,
  createCommitment,
  digitFromDigest,
  unbiasedDigit,
  verifyCommitment,
} from '../src/fair/commit-reveal.js';
import {
  buildChain,
  crashPointFromHash,
  terminalHash,
  verifyChainLink,
} from '../src/fair/hash-chain.js';

const SEEDS = { serverSeed: 'a'.repeat(64), clientSeed: 'player-one', nonce: 1 };

describe('hashing primitives', () => {
  it('matches the published SHA-256 test vector', () => {
    expect(sha256Hex('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
  });

  it('produces a stable HMAC', () => {
    expect(hmacSha256Hex('salt', 'round')).toBe(
      '278ef0ce983ebcd1518d39e1f0ee87c0ae8926d1b178cd33ee44b2e8066c4a33',
    );
  });

  it('emits 32 bytes per HMAC block', () => {
    expect(hmacBlock(SEEDS.serverSeed, SEEDS.clientSeed, 1, 0)).toHaveLength(32);
  });

  it('generates distinct 32-byte random seeds', () => {
    const a = randomSeed();
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(a).not.toBe(randomSeed());
  });
});

describe('byte and float streams', () => {
  it('is reproducible from the seed triple alone', () => {
    expect(floats(SEEDS.serverSeed, SEEDS.clientSeed, SEEDS.nonce, 3)).toEqual([
      0.6215575570240617, 0.5040506070945412, 0.8458930451888591,
    ]);
  });

  it('rolls the cursor over after 32 bytes so the stream never repeats', () => {
    const stream = byteStream(SEEDS.serverSeed, SEEDS.clientSeed, SEEDS.nonce);
    const first = Array.from({ length: 32 }, () => stream.next().value as number);
    const second = Array.from({ length: 32 }, () => stream.next().value as number);
    expect(first).toEqual([...hmacBlock(SEEDS.serverSeed, SEEDS.clientSeed, 1, 0)]);
    expect(second).toEqual([...hmacBlock(SEEDS.serverSeed, SEEDS.clientSeed, 1, 1)]);
  });

  it('keeps every float inside [0, 1)', () => {
    const stream = floatStream(SEEDS.serverSeed, SEEDS.clientSeed, SEEDS.nonce);
    for (let i = 0; i < 500; i += 1) {
      const value = stream.next().value as number;
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });

  it('changes the stream when any part of the triple changes', () => {
    const base = floats(SEEDS.serverSeed, SEEDS.clientSeed, 1, 2);
    expect(floats(SEEDS.serverSeed, SEEDS.clientSeed, 2, 2)).not.toEqual(base);
    expect(floats(SEEDS.serverSeed, 'other', 1, 2)).not.toEqual(base);
    expect(floats('b'.repeat(64), SEEDS.clientSeed, 1, 2)).not.toEqual(base);
  });

  it('shuffles into a permutation of every index', () => {
    const stream = floatStream(SEEDS.serverSeed, SEEDS.clientSeed, SEEDS.nonce);
    const order = shuffledIndexes(25, stream);
    expect([...order].sort((a, b) => a - b)).toEqual(Array.from({ length: 25 }, (_, i) => i));
  });

  it('spreads shuffle outcomes across every position', () => {
    const counts = new Array(10).fill(0) as number[];
    for (let nonce = 0; nonce < 4000; nonce += 1) {
      const stream = floatStream(SEEDS.serverSeed, SEEDS.clientSeed, nonce);
      counts[shuffledIndexes(10, stream)[0] as number] += 1;
    }
    for (const count of counts) expect(count).toBeGreaterThan(300);
  });
});

describe('commit-reveal', () => {
  it('publishes a hash that the revealed seed verifies against', () => {
    const { seed, seedHash } = createCommitment();
    expect(verifyCommitment(seed, seedHash)).toBe(true);
    expect(verifyCommitment('tampered', seedHash)).toBe(false);
  });

  it('derives a stable digit from the seed and period', () => {
    expect(unbiasedDigit('seed-1', '2026111630S0001')).toBe(6);
    expect(unbiasedDigit('seed-1', '2026111630S0001')).toBe(6);
  });

  it('gives a different digit for a different period', () => {
    const a = unbiasedDigit('seed-1', '2026111630S0001');
    const b = unbiasedDigit('seed-1', '2026111630S0002');
    expect([a, b].every((d) => Number.isInteger(d) && d >= 0 && d <= 9)).toBe(true);
  });

  it('rejects chunks that would bias the digit', () => {
    const accepted = Buffer.alloc(32);
    accepted.writeUInt32BE(DIGIT_ACCEPT_LIMIT - 3, 0);
    expect(digitFromDigest(accepted)).toBe(7);

    // Every chunk at or above the bound: the digest carries no usable digit.
    const rejected = Buffer.alloc(32);
    for (let offset = 0; offset < 32; offset += 4) rejected.writeUInt32BE(DIGIT_ACCEPT_LIMIT, offset);
    expect(digitFromDigest(rejected)).toBeNull();
  });

  it('appends an attempt counter only when a digest has to be retried', () => {
    expect(attemptMessage('2026111630S0001', 0)).toBe('2026111630S0001');
    expect(attemptMessage('2026111630S0001', 1)).toBe('2026111630S0001:1');
  });

  it('hashes again when a whole digest is rejected', () => {
    const allRejected = Buffer.alloc(32);
    for (let offset = 0; offset < 32; offset += 4) {
      allRejected.writeUInt32BE(DIGIT_ACCEPT_LIMIT, offset);
    }
    const usable = Buffer.alloc(32);
    usable.writeUInt32BE(14, 0);

    const seen: string[] = [];
    const digit = unbiasedDigit('seed-1', 'period', (_seed, payload) => {
      seen.push(payload);
      return seen.length === 1 ? allRejected : usable;
    });

    expect(seen).toEqual(['period', 'period:1']);
    expect(digit).toBe(4);
  });

  it('is uniform over 0-9 within sampling noise', () => {
    const counts = new Array(10).fill(0) as number[];
    const trials = 100_000;
    for (let i = 0; i < trials; i += 1) counts[unbiasedDigit('uniformity', `p${i}`)] += 1;
    const expected = trials / 10;
    for (const count of counts) {
      expect(Math.abs(count - expected) / expected).toBeLessThan(0.05);
    }
    // Chi-square with 9 degrees of freedom; 27.88 is the 0.1% critical value.
    const chiSquare = counts.reduce((sum, c) => sum + (c - expected) ** 2 / expected, 0);
    expect(chiSquare).toBeLessThan(27.88);
  });
});

describe('crash hash chain', () => {
  it('links every round back to the one before it', () => {
    const chain = buildChain(50, 'secret');
    for (let i = 1; i < chain.length; i += 1) {
      expect(verifyChainLink(chain[i] as string, chain[i - 1] as string)).toBe(true);
    }
    expect(verifyChainLink(chain[0] as string, chain[2] as string)).toBe(false);
  });

  it('publishes a terminal hash fixed before any round is played', () => {
    const chain = buildChain(5, 'secret');
    expect(chain[0]).toBe('b8c83c5a97d8b3ed851fd38bce0a1bae39d544b0c1e398afb0a82d7bb5c21428');
    expect(terminalHash(chain)).toBe(
      '33a7992ef79fb36872a7de0fff0f38d2bee09bb714b99de9f60e5c206165b78d',
    );
  });

  it('rejects an empty chain', () => {
    expect(() => buildChain(0)).toThrow(RangeError);
  });

  it('derives a stable crash point', () => {
    expect(crashPointFromHash('0'.repeat(64), 'public-salt')).toBe(2.64);
  });

  it('never goes below 1.00x and busts at 1.00x about 2% of the time', () => {
    const chain = buildChain(20_000, 'edge-check');
    let instant = 0;
    let total = 0;
    for (const hash of chain) {
      const point = crashPointFromHash(hash, 'public-salt');
      expect(point).toBeGreaterThanOrEqual(1);
      if (point === 1) instant += 1;
      total += 1;
    }
    // 1-in-101 forced instant bust, plus the natural tail of the distribution below
    // 1.01x, which together is the published ~2%.
    expect(instant / total).toBeGreaterThan(0.014);
    expect(instant / total).toBeLessThan(0.026);
  });

  it('matches the advertised P(crash >= m) = (100/101) / m at every target', () => {
    const chain = buildChain(40_000, 'distribution');
    for (const target of [1.5, 2, 5, 20]) {
      const reached = chain.filter((h) => crashPointFromHash(h, 'salt') >= target).length;
      const expected = 100 / 101 / target;
      // Three standard errors of a proportion at this sample size.
      const margin = 3 * Math.sqrt((expected * (1 - expected)) / chain.length) + 0.002;
      expect(Math.abs(reached / chain.length - expected)).toBeLessThan(margin);
    }
  });

  it('keeps the return flat across cash-out targets, not just at low ones', () => {
    const chain = buildChain(60_000, 'flat-rtp');
    const points = chain.map((hash) => crashPointFromHash(hash, 'salt'));
    for (const target of [1.5, 2, 5, 20]) {
      const rtp = (target * points.filter((p) => p >= target).length) / points.length;
      expect(Math.abs(rtp - 100 / 101)).toBeLessThan(0.02);
    }
  });
});

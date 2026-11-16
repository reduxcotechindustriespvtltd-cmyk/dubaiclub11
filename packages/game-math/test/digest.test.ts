import { describe, expect, it } from 'vitest';
import * as node from '../src/fair/digest.js';
import * as browser from '../src/fair/digest.browser.js';

/**
 * The server hashes with node:crypto and the verification page hashes with @noble/hashes.
 * If those two ever disagreed, a player checking a round in their browser would be told
 * the operator cheated when it had not — so they are pinned together here.
 */
const SAMPLES = [
  '',
  'abc',
  'player-one:1:0',
  '2026111630S0001',
  'a'.repeat(64),
  'a'.repeat(200),
  'unicode: café 🎲 日本語',
];

describe('node and browser digests agree', () => {
  it('matches the published SHA-256 vector in both implementations', () => {
    const expected = 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad';
    expect(node.sha256Hex('abc')).toBe(expected);
    expect(browser.sha256Hex('abc')).toBe(expected);
  });

  it('produces identical SHA-256 for every sample', () => {
    for (const sample of SAMPLES) {
      expect(browser.sha256Hex(sample)).toBe(node.sha256Hex(sample));
    }
  });

  it('produces identical HMAC-SHA256 for every key and message pair', () => {
    for (const key of SAMPLES) {
      for (const message of SAMPLES) {
        expect(browser.hmacSha256Hex(key, message)).toBe(node.hmacSha256Hex(key, message));
        expect([...browser.hmacSha256(key, message)]).toEqual([...node.hmacSha256(key, message)]);
      }
    }
  });

  it('hex-encodes bytes the same way', () => {
    const bytes = Uint8Array.from([0, 1, 15, 16, 127, 128, 254, 255]);
    expect(browser.toHex(bytes)).toBe('00010f107f80feff');
    expect(node.toHex(bytes)).toBe('00010f107f80feff');
  });

  it('generates 32-byte random seeds in both implementations', () => {
    expect(node.randomSeed()).toMatch(/^[0-9a-f]{64}$/);
    expect(browser.randomSeed()).toMatch(/^[0-9a-f]{64}$/);
    expect(browser.randomSeed()).not.toBe(browser.randomSeed());
  });
});

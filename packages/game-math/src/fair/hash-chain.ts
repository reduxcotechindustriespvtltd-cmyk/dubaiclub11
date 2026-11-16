import { sha256Hex, hmacSha256Hex, randomSeed } from './bytes.js';

/**
 * Reverse hash chain for the crash game.
 *
 * A secret seed is hashed N times. The LAST hash produced is published up front as the
 * terminal hash, and rounds consume the chain in reverse, so every future round's hash
 * is already fixed and nobody — including the operator — can swap one in later.
 * Verification is one SHA256: sha256(roundHash) === previousRoundHash.
 */
export function buildChain(length: number, secret = randomSeed()): string[] {
  if (length < 1) throw new RangeError('chain length must be at least 1');
  const generated: string[] = new Array(length);
  let current = sha256Hex(secret);
  for (let i = 0; i < length; i += 1) {
    generated[i] = current;
    current = sha256Hex(current);
  }
  // Returned in play order: the chain is consumed backwards, so hashing the round
  // currently in play yields the hash of the round played before it.
  return generated.reverse();
}

/** Published before the first round; hashing round 1 reproduces it. */
export function terminalHash(chain: string[]): string {
  return sha256Hex(chain[0] as string);
}

/** A round's hash is valid when hashing it yields the hash of the round played before it. */
export function verifyChainLink(roundHash: string, previousRoundHash: string): boolean {
  return sha256Hex(roundHash) === previousRoundHash;
}

/**
 * Crash point from a round hash, salted with a public value so the operator cannot
 * grind the chain for favourable outcomes.
 *
 * ~1% house edge: one round in 101 crashes instantly at 1.00x. Otherwise the point is
 * drawn from the standard 52-bit distribution where P(crash >= m) = 0.99 / m.
 */
export function crashPointFromHash(roundHash: string, salt: string): number {
  const hash = hmacSha256Hex(salt, roundHash);
  if (BigInt(`0x${hash}`) % 101n === 0n) return 1;
  const h = Number.parseInt(hash.slice(0, 13), 16);
  const e = 2 ** 52;
  return Math.floor((100 * e - h) / (e - h)) / 100;
}

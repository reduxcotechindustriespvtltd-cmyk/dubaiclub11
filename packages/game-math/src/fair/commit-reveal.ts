import { hmacSha256, randomSeed, sha256Hex } from './digest.js';

/**
 * Commit-reveal fairness for the shared-round games (colour prediction).
 *
 * When a round opens the server generates a random 32-byte seed and publishes only
 * SHA256(seed). When the round ends the seed itself is published, so every player can
 * recompute the result and confirm the hash they were shown beforehand.
 */
export interface RoundCommitment {
  seed: string;
  seedHash: string;
}

export function createCommitment(): RoundCommitment {
  const seed = randomSeed();
  return { seed, seedHash: sha256Hex(seed) };
}

export function verifyCommitment(seed: string, seedHash: string): boolean {
  return sha256Hex(seed) === seedHash;
}

const UINT32_MAX_PLUS_ONE = 2 ** 32;

/** Largest multiple of 10 representable in 32 bits — the rejection-sampling bound. */
export const DIGIT_ACCEPT_LIMIT = Math.floor(UINT32_MAX_PLUS_ONE / 10) * 10;

/**
 * Reads a digest as successive big-endian 32-bit chunks and returns the first chunk that
 * falls below the rejection bound, reduced to 0-9. Returns null when every chunk in the
 * digest was rejected, which happens with probability (6/2^32)^8.
 */
export function digitFromDigest(digest: Uint8Array): number | null {
  const view = new DataView(digest.buffer, digest.byteOffset, digest.byteLength);
  for (let offset = 0; offset + 4 <= digest.length; offset += 4) {
    const chunk = view.getUint32(offset, false);
    if (chunk < DIGIT_ACCEPT_LIMIT) return chunk % 10;
  }
  return null;
}

/**
 * Message hashed on attempt `round`. The first attempt uses the period id itself, so the
 * published verification steps stay simple; later attempts append the attempt number.
 */
export function attemptMessage(message: string, round: number): string {
  return round === 0 ? message : `${message}:${round}`;
}

/** Digest used by {@link unbiasedDigit}; injectable so the retry path can be exercised. */
export type DigestFn = (seed: string, payload: string) => Uint8Array;

export const hmacDigest: DigestFn = (seed, payload) => hmacSha256(seed, payload);

/**
 * Returns a digit 0-9 from HMAC_SHA256(seed, message) without modulo bias.
 *
 * Chunks at or above the rejection bound are discarded. If every chunk of a digest is
 * rejected the message is extended with an attempt counter and hashed again, so the
 * function always terminates while every digit stays exactly 1-in-10 likely.
 */
export function unbiasedDigit(seed: string, message: string, digest: DigestFn = hmacDigest): number {
  let round = 0;
  let digit: number | null = null;
  while (digit === null) {
    digit = digitFromDigest(digest(seed, attemptMessage(message, round)));
    round += 1;
  }
  return digit;
}

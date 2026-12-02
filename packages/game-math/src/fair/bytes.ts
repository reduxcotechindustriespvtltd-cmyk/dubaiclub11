import { hmacSha256 } from './digest.js';

export { sha256Hex, hmacSha256Hex, randomSeed, toHex } from './digest.js';

/**
 * Deterministic byte source for single-player ("originals") games.
 *
 *   HMAC_SHA256(serverSeed, `${clientSeed}:${nonce}:${cursor}`)
 *
 * Each HMAC produces 32 bytes. When those are exhausted the cursor advances and a
 * fresh HMAC is computed, so a stream of unlimited length is available while every
 * byte stays reproducible by anyone holding the three seeds.
 */
export function hmacBlock(
  serverSeed: string,
  clientSeed: string,
  nonce: number,
  cursor: number,
): Uint8Array {
  return hmacSha256(serverSeed, `${clientSeed}:${nonce}:${cursor}`);
}

export function* byteStream(
  serverSeed: string,
  clientSeed: string,
  nonce: number,
  startCursor = 0,
): Generator<number, never, unknown> {
  let cursor = startCursor;
  for (;;) {
    const block = hmacBlock(serverSeed, clientSeed, nonce, cursor);
    for (const byte of block) yield byte;
    cursor += 1;
  }
}

/**
 * Converts groups of four bytes into a float in [0, 1).
 * This is the conversion used by every originals game, so a given (serverSeed,
 * clientSeed, nonce) always yields the same sequence of floats.
 */
export function* floatStream(
  serverSeed: string,
  clientSeed: string,
  nonce: number,
  startCursor = 0,
): Generator<number, never, unknown> {
  const bytes = byteStream(serverSeed, clientSeed, nonce, startCursor);
  for (;;) {
    let value = 0;
    for (let i = 1; i <= 4; i += 1) {
      value += (bytes.next().value as number) / 256 ** i;
    }
    yield value;
  }
}

/** Takes `count` floats from a fresh stream. */
export function floats(
  serverSeed: string,
  clientSeed: string,
  nonce: number,
  count: number,
): number[] {
  const stream = floatStream(serverSeed, clientSeed, nonce);
  const out: number[] = [];
  for (let i = 0; i < count; i += 1) out.push(stream.next().value as number);
  return out;
}

/**
 * Fisher-Yates shuffle driven by the float stream. Used by Mines and Keno so the
 * selection is reproducible from the seeds alone.
 */
export function shuffledIndexes(
  size: number,
  stream: Generator<number, never, unknown>,
): number[] {
  const order = Array.from({ length: size }, (_, i) => i);
  for (let i = size - 1; i > 0; i -= 1) {
    const j = Math.floor((stream.next().value as number) * (i + 1));
    const a = order[i] as number;
    order[i] = order[j] as number;
    order[j] = a;
  }
  return order;
}

/**
 * An integer in [0, size) with no modulo bias.
 *
 * Four bytes are read as a 32-bit value and rejected when they fall in the short tail
 * that would make some outcomes likelier than others, so every pocket of a roulette
 * wheel or stop on a reel is exactly as likely as every other. Rejection is drawn from
 * the same stream, so the result stays reproducible from the seeds alone.
 */
export function unbiasedInt(stream: Generator<number, never, unknown>, size: number): number {
  if (!Number.isInteger(size) || size < 1 || size > 2 ** 24) {
    throw new RangeError(`unbiasedInt size must be an integer 1-${2 ** 24}`);
  }
  const limit = 2 ** 32 - (2 ** 32 % size);
  for (;;) {
    let value = 0;
    for (let i = 0; i < 4; i += 1) {
      value = value * 256 + (stream.next().value as number);
    }
    if (value < limit) return value % size;
  }
}

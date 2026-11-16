import { createHmac, createHash, randomBytes } from 'node:crypto';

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
): Buffer {
  return createHmac('sha256', serverSeed).update(`${clientSeed}:${nonce}:${cursor}`).digest();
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

export function sha256Hex(input: string): string {
  return createHash('sha256').update(input).digest('hex');
}

export function hmacSha256Hex(key: string, message: string): string {
  return createHmac('sha256', key).update(message).digest('hex');
}

/** 32 random bytes as hex — used for server seeds and round seeds. */
export function randomSeed(): string {
  return randomBytes(32).toString('hex');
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

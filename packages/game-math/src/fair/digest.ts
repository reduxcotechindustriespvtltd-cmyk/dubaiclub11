/**
 * Hashing primitives, Node implementation.
 *
 * The browser gets `digest.browser.ts` instead, via the `browser` field in package.json.
 * Both produce byte-for-byte identical output — the swap exists only because the server
 * settles tens of millions of rounds and node:crypto is about twice as fast, while the
 * verification page has to run the same maths with no Node APIs available.
 *
 * Any change here must be mirrored there; `digest.test.ts` checks the two agree.
 */
import { createHash, createHmac, randomBytes } from 'node:crypto';

export function sha256Hex(input: string): string {
  return createHash('sha256').update(input).digest('hex');
}

export function hmacSha256(key: string, message: string): Uint8Array {
  return new Uint8Array(createHmac('sha256', key).update(message).digest());
}

export function hmacSha256Hex(key: string, message: string): string {
  return createHmac('sha256', key).update(message).digest('hex');
}

/** 32 cryptographically random bytes as hex — used for server seeds and round seeds. */
export function randomSeed(): string {
  return randomBytes(32).toString('hex');
}

export function toHex(bytes: Uint8Array): string {
  let out = '';
  for (const byte of bytes) out += byte.toString(16).padStart(2, '0');
  return out;
}

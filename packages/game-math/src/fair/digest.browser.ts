/**
 * Hashing primitives, browser implementation. See digest.ts for why this exists.
 *
 * Uses @noble/hashes so the verification page can recompute a result with no Node APIs,
 * synchronously (Web Crypto's digest is async, which would make every call site await).
 */
import { hmac } from '@noble/hashes/hmac';
import { sha256 } from '@noble/hashes/sha256';

const encoder = new TextEncoder();

export function toHex(bytes: Uint8Array): string {
  let out = '';
  for (const byte of bytes) out += byte.toString(16).padStart(2, '0');
  return out;
}

export function sha256Hex(input: string): string {
  return toHex(sha256(encoder.encode(input)));
}

export function hmacSha256(key: string, message: string): Uint8Array {
  return hmac(sha256, encoder.encode(key), encoder.encode(message));
}

export function hmacSha256Hex(key: string, message: string): string {
  return toHex(hmacSha256(key, message));
}

export function randomSeed(): string {
  const bytes = new Uint8Array(32);
  globalThis.crypto.getRandomValues(bytes);
  return toHex(bytes);
}

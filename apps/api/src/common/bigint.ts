/**
 * BigInt has no JSON representation, and Rupees must never be rounded through a float.
 * Serialising them as decimal strings keeps every value exact end to end.
 */
export function installBigIntJson(): void {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (BigInt.prototype as any).toJSON = function toJSON(this: bigint): string {
    return this.toString();
  };
}

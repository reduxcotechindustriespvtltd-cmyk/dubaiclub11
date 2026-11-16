/** Exact small-range combinatorics used by the originals' payout tables. */

export function combinations(n: number, k: number): number {
  if (k < 0 || k > n) return 0;
  const kk = Math.min(k, n - k);
  let result = 1;
  for (let i = 1; i <= kk; i += 1) {
    result = (result * (n - kk + i)) / i;
  }
  return Math.round(result);
}

/** P(exactly `hits` of `picks` are among `drawn` numbers out of `total`). */
export function hypergeometric(
  total: number,
  drawn: number,
  picks: number,
  hits: number,
): number {
  return (
    (combinations(drawn, hits) * combinations(total - drawn, picks - hits)) /
    combinations(total, picks)
  );
}

export function binomialPmf(n: number, k: number, p = 0.5): number {
  return combinations(n, k) * p ** k * (1 - p) ** (n - k);
}

/** Rounds a multiplier to two decimals without float drift. */
export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Memoises a pure table builder. Payout tables depend only on their arguments and are
 * rebuilt for every single bet otherwise, which dominates settlement cost.
 * The cached array is frozen, so a caller cannot corrupt the table for everyone else.
 */
export function memoiseTable<A extends readonly (string | number)[]>(
  build: (...args: A) => number[],
): (...args: A) => readonly number[] {
  const cache = new Map<string, readonly number[]>();
  return (...args: A): readonly number[] => {
    const key = args.join('|');
    const hit = cache.get(key);
    if (hit) return hit;
    const table = Object.freeze(build(...args));
    cache.set(key, table);
    return table;
  };
}

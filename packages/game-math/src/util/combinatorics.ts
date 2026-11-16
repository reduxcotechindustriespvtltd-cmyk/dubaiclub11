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

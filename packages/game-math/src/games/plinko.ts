import { byteStream } from '../fair/bytes.js';
import { binomialPmf, memoiseTable, round2 } from '../util/combinatorics.js';
import type { SeedTriple } from '../types.js';

/**
 * Plinko: a ball falls through `rows` of pegs, going left or right at each one, and lands
 * in one of `rows + 1` buckets. The payout table is derived from the binomial landing
 * distribution and a risk-dependent steepness, so the configured RTP holds exactly for
 * every row count rather than being hand-tuned per table.
 */
export const PLINKO_RTP = 0.99;
export const PLINKO_MIN_ROWS = 8;
export const PLINKO_MAX_ROWS = 16;

export type PlinkoRisk = 'LOW' | 'MEDIUM' | 'HIGH';

/** How sharply the multiplier grows per step away from the centre bucket. */
const RISK_STEEPNESS: Record<PlinkoRisk, number> = {
  LOW: 1.5,
  MEDIUM: 2.0,
  HIGH: 2.75,
};

export function assertRows(rows: number): void {
  if (!Number.isInteger(rows) || rows < PLINKO_MIN_ROWS || rows > PLINKO_MAX_ROWS) {
    throw new RangeError(`plinko rows must be an integer ${PLINKO_MIN_ROWS}-${PLINKO_MAX_ROWS}`);
  }
}

function buildPlinkoTable(rows: number, risk: PlinkoRisk, rtp: number): number[] {
  assertRows(rows);
  const steepness = RISK_STEEPNESS[risk];
  const centre = rows / 2;
  const shape = Array.from({ length: rows + 1 }, (_, i) => steepness ** Math.abs(i - centre));
  const expected = shape.reduce((sum, s, i) => sum + binomialPmf(rows, i) * s, 0);
  return shape.map((s) => round2((rtp * s) / expected));
}

const plinkoTableMemo = memoiseTable(buildPlinkoTable);

export function plinkoTable(
  rows: number,
  risk: PlinkoRisk,
  rtp = PLINKO_RTP,
): readonly number[] {
  return plinkoTableMemo(rows, risk, rtp);
}

/** Left/right decisions for one drop: `true` means the ball went right. */
export function plinkoPath(seeds: SeedTriple, rows: number): boolean[] {
  assertRows(rows);
  const bytes = byteStream(seeds.serverSeed, seeds.clientSeed, seeds.nonce);
  return Array.from({ length: rows }, () => ((bytes.next().value as number) & 1) === 1);
}

/** Bucket index 0..rows — the number of rightward steps the ball took. */
export function plinkoBucket(path: boolean[]): number {
  return path.reduce((count, right) => count + (right ? 1 : 0), 0);
}

export function plinkoPayout(
  stake: bigint,
  bucket: number,
  rows: number,
  risk: PlinkoRisk,
  rtp = PLINKO_RTP,
): bigint {
  const multiplier = plinkoTable(rows, risk, rtp)[bucket];
  if (multiplier === undefined) throw new RangeError(`bucket ${bucket} does not exist`);
  return (stake * BigInt(Math.round(multiplier * 100))) / 100n;
}

/** Theoretical RTP of a table after rounding, used by the tests. */
export function plinkoRtp(rows: number, risk: PlinkoRisk, rtp = PLINKO_RTP): number {
  return plinkoTable(rows, risk, rtp).reduce(
    (sum, m, i) => sum + binomialPmf(rows, i) * m,
    0,
  );
}

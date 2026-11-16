import { floatStream, shuffledIndexes } from '../fair/bytes.js';
import { hypergeometric, memoiseTable, round2 } from '../util/combinatorics.js';
import type { SeedTriple } from '../types.js';

/**
 * Keno: 40 numbers, 10 drawn, the player picks 1-10. The payout table is generated from
 * the hypergeometric hit distribution, so the configured RTP holds for every pick count
 * and every risk level instead of relying on a hand-written table.
 */
export const KENO_TOTAL = 40;
export const KENO_DRAWN = 10;
export const KENO_MAX_PICKS = 10;
export const KENO_RTP = 0.99;

/**
 * Hard ceiling on any single keno multiplier. Without it the rarest outcomes generate
 * astronomically large multipliers (a perfect 10-of-10 is a 1-in-847,660,528 event), which
 * would be a real exposure on a maximum stake. Capped entries have their lost return
 * redistributed across the uncapped ones, so the table still pays the configured RTP.
 */
export const KENO_MAX_MULTIPLIER = 5_000;

export type KenoRisk = 'LOW' | 'CLASSIC' | 'MEDIUM' | 'HIGH';

/**
 * Higher values concentrate the return in the rarest outcomes. Kept well below 1 — at
 * alpha = 1 every hit count would contribute equally to the return, which pushes almost
 * all of the RTP into once-in-a-million outcomes and makes the table impossible to
 * validate (and unpleasant to play).
 */
const RISK_ALPHA: Record<KenoRisk, number> = {
  LOW: 0.25,
  CLASSIC: 0.4,
  MEDIUM: 0.52,
  HIGH: 0.65,
};

export function assertPicks(picks: number): void {
  if (!Number.isInteger(picks) || picks < 1 || picks > KENO_MAX_PICKS) {
    throw new RangeError(`keno picks must be an integer 1-${KENO_MAX_PICKS}`);
  }
}

/** Lowest hit count that pays for a given number of picks. */
export function kenoPayingThreshold(picks: number): number {
  assertPicks(picks);
  if (picks <= 2) return picks;
  return Math.ceil(picks / 2);
}

function buildKenoTable(
  picks: number,
  risk: KenoRisk,
  rtp: number,
  maxMultiplier: number,
): number[] {
  const threshold = kenoPayingThreshold(picks);
  const alpha = RISK_ALPHA[risk];
  const probabilities = Array.from({ length: picks + 1 }, (_, hits) =>
    hypergeometric(KENO_TOTAL, KENO_DRAWN, picks, hits),
  );
  const shape = probabilities.map((p, hits) => (hits < threshold ? 0 : (1 / p) ** alpha));

  const capped = new Set<number>();
  for (;;) {
    let fixedReturn = 0;
    let freeExpected = 0;
    shape.forEach((s, hits) => {
      if (capped.has(hits)) fixedReturn += (probabilities[hits] as number) * maxMultiplier;
      else freeExpected += (probabilities[hits] as number) * s;
    });
    if (freeExpected === 0) break;
    const scale = (rtp - fixedReturn) / freeExpected;
    const newlyCapped = shape.filter(
      (s, hits) => !capped.has(hits) && s > 0 && s * scale > maxMultiplier,
    ).length;
    if (newlyCapped === 0) {
      return shape.map((s, hits) =>
        capped.has(hits) ? maxMultiplier : s === 0 ? 0 : round2(s * scale),
      );
    }
    shape.forEach((s, hits) => {
      if (!capped.has(hits) && s > 0 && s * scale > maxMultiplier) capped.add(hits);
    });
  }
  // Reached only when the cap is so low that every paying outcome is capped.
  return shape.map((s, hits) => (capped.has(hits) ? maxMultiplier : 0));
}

const kenoTableMemo = memoiseTable(buildKenoTable);

/** Multipliers indexed by hit count, 0..picks. */
export function kenoTable(
  picks: number,
  risk: KenoRisk,
  rtp = KENO_RTP,
  maxMultiplier = KENO_MAX_MULTIPLIER,
): readonly number[] {
  return kenoTableMemo(picks, risk, rtp, maxMultiplier);
}

/** The 10 drawn numbers (1-40), derived from the seeds alone. */
export function kenoDraw(seeds: SeedTriple): number[] {
  const stream = floatStream(seeds.serverSeed, seeds.clientSeed, seeds.nonce);
  return shuffledIndexes(KENO_TOTAL, stream)
    .slice(0, KENO_DRAWN)
    .map((i) => i + 1)
    .sort((a, b) => a - b);
}

export function kenoHits(picks: number[], draw: number[]): number {
  const drawn = new Set(draw);
  return picks.reduce((count, pick) => count + (drawn.has(pick) ? 1 : 0), 0);
}

export function kenoPayout(
  stake: bigint,
  picks: number[],
  draw: number[],
  risk: KenoRisk,
  rtp = KENO_RTP,
): bigint {
  const multiplier = kenoTable(picks.length, risk, rtp)[kenoHits(picks, draw)] as number;
  return (stake * BigInt(Math.round(multiplier * 100))) / 100n;
}

/** Theoretical RTP of a table after rounding, used by the tests. */
export function kenoRtp(picks: number, risk: KenoRisk, rtp = KENO_RTP): number {
  return kenoTable(picks, risk, rtp).reduce(
    (sum, m, hits) => sum + hypergeometric(KENO_TOTAL, KENO_DRAWN, picks, hits) * m,
    0,
  );
}

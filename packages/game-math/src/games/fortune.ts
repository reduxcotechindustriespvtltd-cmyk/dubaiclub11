import { floatStream } from '../fair/bytes.js';
import { memoiseTable } from '../util/combinatorics.js';
import type { SeedTriple } from '../types.js';

/**
 * Fortune Wheel: one spin of a wheel whose segments each carry a multiplier, many of
 * them zero. Risk decides the shape — how many segments pay and how far apart the
 * payouts are spread — and the table is then scaled so that whatever shape is chosen,
 * the wheel returns the configured RTP.
 *
 * The scale is computed rather than typed in, so a new shape cannot accidentally ship a
 * wheel that pays the wrong return. The figures are rounded to two decimals afterwards
 * — which moves the return by a hair — so `fortuneRtp` reports what the rounded table
 * actually pays rather than the target it was built from.
 */
export const FORTUNE_RTP = 0.99;
export const FORTUNE_SEGMENT_COUNTS = [10, 20, 30, 40, 50] as const;

export type FortuneRisk = 'LOW' | 'MEDIUM' | 'HIGH';
export type FortuneSegments = (typeof FORTUNE_SEGMENT_COUNTS)[number];

/**
 * The shape of a wheel, before scaling: how large a share of the segments pays, and at
 * what relative size. Shares that do not fill the wheel leave the rest at zero.
 */
interface FortuneBand {
  share: number;
  relative: number;
}

const SHAPES: Record<FortuneRisk, FortuneBand[]> = {
  // Lands on something most of the time, and rarely by much.
  LOW: [
    { share: 0.1, relative: 2 },
    { share: 0.25, relative: 1.5 },
    { share: 0.35, relative: 1.2 },
  ],
  MEDIUM: [
    { share: 0.05, relative: 5 },
    { share: 0.15, relative: 2 },
    { share: 0.2, relative: 1.5 },
  ],
  // One long shot, a thin band under it, and a lot of nothing.
  HIGH: [
    { share: 0.02, relative: 50 },
    { share: 0.08, relative: 5 },
  ],
};

export function assertFortuneSegments(segments: number): asserts segments is FortuneSegments {
  if (!(FORTUNE_SEGMENT_COUNTS as readonly number[]).includes(segments)) {
    throw new RangeError(`fortune wheel segments must be one of ${FORTUNE_SEGMENT_COUNTS.join(', ')}`);
  }
}

function buildFortuneTable(segments: number, risk: FortuneRisk, rtp: number): number[] {
  assertFortuneSegments(segments);
  const bands = SHAPES[risk];
  if (!bands) throw new RangeError(`unknown fortune risk ${risk}`);

  // One entry per paying segment, largest first, so the long shot is placed first and
  // the smaller bands fill in around it.
  const paying: number[] = [];
  for (const band of bands) {
    const count = Math.max(1, Math.round(band.share * segments));
    for (let i = 0; i < count; i += 1) paying.push(band.relative);
  }
  if (paying.length > segments) paying.length = segments;

  // Scale so the whole wheel returns the configured RTP: mean payout per spin is the
  // sum of the paying segments divided by every segment on the wheel.
  const raw = paying.reduce((sum, value) => sum + value, 0) / segments;
  const scale = rtp / raw;

  const table = new Array<number>(segments).fill(0);
  paying.forEach((relative, index) => {
    // Spread the paying segments evenly around the rim rather than bunching them.
    const position = Math.floor((index * segments) / paying.length);
    table[position] = Math.round(relative * scale * 100) / 100;
  });
  return table;
}

const cachedTable = memoiseTable((segments: number, risk: string, rtp: number) =>
  buildFortuneTable(segments, risk as FortuneRisk, rtp),
);

/** The wheel as it is drawn and paid, clockwise from the pointer. */
export function fortuneTable(
  segments: number,
  risk: FortuneRisk,
  rtp = FORTUNE_RTP,
): readonly number[] {
  return cachedTable(segments, risk, rtp);
}

/** What the table actually returns once its figures have been rounded. */
export function fortuneRtp(segments: number, risk: FortuneRisk, rtp = FORTUNE_RTP): number {
  const table = fortuneTable(segments, risk, rtp);
  return table.reduce((sum, value) => sum + value, 0) / table.length;
}

/** The segment the pointer stops on. */
export function fortuneSpin(seeds: SeedTriple, segments: number): number {
  assertFortuneSegments(segments);
  const stream = floatStream(seeds.serverSeed, seeds.clientSeed, seeds.nonce);
  return Math.floor((stream.next().value as number) * segments);
}

export function fortunePayout(
  stake: bigint,
  segment: number,
  segments: number,
  risk: FortuneRisk,
  rtp = FORTUNE_RTP,
): bigint {
  const table = fortuneTable(segments, risk, rtp);
  const multiplier = table[segment];
  if (multiplier === undefined) throw new RangeError(`segment ${segment} is not on this wheel`);
  return (stake * BigInt(Math.round(multiplier * 100))) / 100n;
}

import { floatStream, shuffledIndexes } from '../fair/bytes.js';
import { combinations, round2 } from '../util/combinatorics.js';
import type { SeedTriple } from '../types.js';

/**
 * Mines: a 5x5 grid with 1-24 hidden mines. Each safe tile raises the multiplier; one
 * mine ends the round. The whole mine layout is fixed by the seeds before the first
 * click, so no tile can move in response to what the player picks.
 */
export const MINES_TILES = 25;
export const MINES_RTP = 0.99;

export function assertMineCount(mines: number): void {
  if (!Number.isInteger(mines) || mines < 1 || mines > MINES_TILES - 1) {
    throw new RangeError(`mines must be an integer between 1 and ${MINES_TILES - 1}`);
  }
}

/** Tile indexes (0-24) holding mines, derived from the seeds alone. */
export function minePositions(seeds: SeedTriple, mines: number): number[] {
  assertMineCount(mines);
  const stream = floatStream(seeds.serverSeed, seeds.clientSeed, seeds.nonce);
  return shuffledIndexes(MINES_TILES, stream).slice(0, mines).sort((a, b) => a - b);
}

/**
 * Multiplier after `revealed` safe tiles. The fair multiplier is the reciprocal of the
 * survival probability; the configured RTP is applied on top.
 */
export function minesMultiplier(mines: number, revealed: number, rtp = MINES_RTP): number {
  assertMineCount(mines);
  const safe = MINES_TILES - mines;
  if (!Number.isInteger(revealed) || revealed < 0 || revealed > safe) {
    throw new RangeError(`cannot reveal ${revealed} safe tiles with ${mines} mines`);
  }
  if (revealed === 0) return 1;
  return round2((rtp * combinations(MINES_TILES, revealed)) / combinations(safe, revealed));
}

export function minesPayout(
  stake: bigint,
  mines: number,
  revealed: number,
  hitMine: boolean,
  rtp = MINES_RTP,
): bigint {
  if (hitMine) return 0n;
  const scaled = BigInt(Math.round(minesMultiplier(mines, revealed, rtp) * 100));
  return (stake * scaled) / 100n;
}

/** Full cash-out ladder for one mine count, shown in the game UI. */
export function minesLadder(mines: number, rtp = MINES_RTP): number[] {
  const safe = MINES_TILES - mines;
  return Array.from({ length: safe }, (_, i) => minesMultiplier(mines, i + 1, rtp));
}

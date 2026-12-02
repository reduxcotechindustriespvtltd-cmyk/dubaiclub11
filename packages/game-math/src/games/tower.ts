import { floatStream, shuffledIndexes } from '../fair/bytes.js';
import type { SeedTriple } from '../types.js';

/**
 * Dragon Tower: a climb up a tower of rows. Every row hides one or more dragon eggs
 * among its tiles; stepping on a safe tile moves the climb up a row, stepping on an egg
 * ends it. The whole tower is fixed by the seeds before the first step, so the tiles a
 * player opens cannot change where the eggs are.
 *
 * Difficulty changes the shape of a row rather than the payout table: the multiplier for
 * clearing `n` rows is always RTP / p^n for that row's safe chance p, which is why every
 * difficulty and every height returns the same RTP.
 *
 * Taller towers are reserved for the kinder shapes. At one safe tile in four, clearing
 * nine rows would pay a quarter of a million times the stake; the tower stops at the row
 * where the top multiplier is still a figure the economy can honour, instead of being
 * capped afterwards — a cap would quietly pay less than the formula a player was shown.
 */
export const TOWER_RTP = 0.99;

export type TowerDifficulty = 'EASY' | 'MEDIUM' | 'HARD' | 'EXPERT' | 'MASTER';

export interface TowerShape {
  /** Tiles in a row. */
  tiles: number;
  /** How many of them are safe. */
  safe: number;
  /** How many rows the tower is. */
  rows: number;
}

export const TOWER_SHAPES: Record<TowerDifficulty, TowerShape> = {
  EASY: { tiles: 4, safe: 3, rows: 9 },
  MEDIUM: { tiles: 3, safe: 2, rows: 9 },
  HARD: { tiles: 2, safe: 1, rows: 8 },
  EXPERT: { tiles: 3, safe: 1, rows: 6 },
  MASTER: { tiles: 4, safe: 1, rows: 5 },
};

export const TOWER_DIFFICULTIES = Object.keys(TOWER_SHAPES) as TowerDifficulty[];

export function towerShape(difficulty: TowerDifficulty): TowerShape {
  const shape = TOWER_SHAPES[difficulty];
  if (!shape) throw new RangeError(`unknown tower difficulty ${difficulty}`);
  return shape;
}

/** The chance a single step is safe. */
export function towerSafeChance(difficulty: TowerDifficulty): number {
  const { tiles, safe } = towerShape(difficulty);
  return safe / tiles;
}

export function assertTowerLevel(difficulty: TowerDifficulty, level: number): void {
  const { rows } = towerShape(difficulty);
  if (!Number.isInteger(level) || level < 1 || level > rows) {
    throw new RangeError(`tower level must be an integer 1-${rows} on ${difficulty}`);
  }
}

/**
 * What clearing `level` rows pays, as a multiple of the stake. Rounded down, so the
 * figure on screen is never larger than the one the maths justifies.
 */
export function towerMultiplier(
  difficulty: TowerDifficulty,
  level: number,
  rtp = TOWER_RTP,
): number {
  assertTowerLevel(difficulty, level);
  return Math.floor((rtp / towerSafeChance(difficulty) ** level) * 100) / 100;
}

/** The whole ladder, row 1 first. */
export function towerLadder(difficulty: TowerDifficulty, rtp = TOWER_RTP): number[] {
  const { rows } = towerShape(difficulty);
  return Array.from({ length: rows }, (_, i) => towerMultiplier(difficulty, i + 1, rtp));
}

/**
 * The safe tiles of every row, lowest row first. Drawn from one stream, so the whole
 * tower follows from (serverSeed, clientSeed, nonce) and can be recomputed later.
 */
export function towerLayout(seeds: SeedTriple, difficulty: TowerDifficulty): number[][] {
  const { tiles, safe, rows } = towerShape(difficulty);
  const stream = floatStream(seeds.serverSeed, seeds.clientSeed, seeds.nonce);
  return Array.from({ length: rows }, () =>
    shuffledIndexes(tiles, stream).slice(0, safe).sort((a, b) => a - b),
  );
}

export interface TowerClimb {
  /** How many rows were cleared. */
  cleared: number;
  /** The row the climb ended on, or null when every chosen row was cleared. */
  failedRow: number | null;
}

/**
 * Walks a chosen path up the tower. `path[i]` is the tile picked on row i; the climb
 * stops at the first row whose tile was not safe.
 */
export function towerClimb(
  layout: number[][],
  path: number[],
  difficulty: TowerDifficulty,
): TowerClimb {
  const { tiles, rows } = towerShape(difficulty);
  if (path.length === 0 || path.length > rows) {
    throw new RangeError(`a ${difficulty} climb covers 1-${rows} rows`);
  }
  for (const [row, tile] of path.entries()) {
    if (!Number.isInteger(tile) || tile < 0 || tile >= tiles) {
      throw new RangeError(`row ${row + 1} has tiles 0-${tiles - 1}`);
    }
    if (!(layout[row] as number[]).includes(tile)) {
      return { cleared: row, failedRow: row };
    }
  }
  return { cleared: path.length, failedRow: null };
}

export function towerPayout(
  stake: bigint,
  difficulty: TowerDifficulty,
  climb: TowerClimb,
  rtp = TOWER_RTP,
): bigint {
  if (climb.failedRow !== null || climb.cleared === 0) return 0n;
  const scaled = BigInt(Math.round(towerMultiplier(difficulty, climb.cleared, rtp) * 100));
  return (stake * scaled) / 100n;
}

/** The return a climb of `level` rows pays, for the simulation and the rules screen. */
export function towerRtp(difficulty: TowerDifficulty, level: number, rtp = TOWER_RTP): number {
  return towerSafeChance(difficulty) ** level * towerMultiplier(difficulty, level, rtp);
}

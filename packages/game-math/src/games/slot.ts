import { byteStream, unbiasedInt } from '../fair/bytes.js';
import type { SeedTriple } from '../types.js';

/**
 * Desert Gold: a five-reel, three-row slot on ten fixed lines.
 *
 * Every reel carries the same forty-position strip, so a symbol has the same chance in
 * every column and the return can be worked out exactly instead of estimated: a line
 * pays when its first three, four or five reels share a symbol, and those are
 * independent draws. `slotRtp` adds up that sum over the whole paytable.
 *
 * The paytable is written as a shape — what each symbol is worth relative to the others
 * — and then scaled so the whole machine returns the configured RTP. Rounding the scaled
 * figures to two decimals moves the return by a fraction of a percent, so the exact
 * figure is recomputed from the rounded table rather than assumed.
 */
export const SLOT_REELS = 5;
export const SLOT_ROWS = 3;
export const SLOT_STRIP_LENGTH = 40;
export const SLOT_RTP = 0.96;
export const SLOT_MIN_MATCH = 3;

export const SLOT_SYMBOLS = [
  'SEVEN',
  'GEM',
  'CROWN',
  'LAMP',
  'CAMEL',
  'ACE',
  'KING',
  'QUEEN',
] as const;

export type SlotSymbol = (typeof SLOT_SYMBOLS)[number];

/** How many of the forty strip positions each symbol holds. */
export const SLOT_WEIGHTS: readonly number[] = [1, 2, 3, 4, 5, 7, 8, 10];

/** What three, four and five of a kind are worth, relative to each other. */
const SHAPE: readonly (readonly number[])[] = [
  [10, 50, 500],
  [8, 30, 250],
  [5, 20, 150],
  [4, 12, 80],
  [3, 8, 50],
  [2, 5, 25],
  [1.5, 4, 20],
  [1, 3, 15],
];

/** Which row each reel contributes to a line, left to right. */
export const SLOT_LINES: readonly (readonly number[])[] = Object.freeze([
  [1, 1, 1, 1, 1],
  [0, 0, 0, 0, 0],
  [2, 2, 2, 2, 2],
  [0, 1, 2, 1, 0],
  [2, 1, 0, 1, 2],
  [0, 0, 1, 2, 2],
  [2, 2, 1, 0, 0],
  [1, 0, 0, 0, 1],
  [1, 2, 2, 2, 1],
  [1, 0, 1, 0, 1],
].map((line) => Object.freeze(line)));

export const SLOT_LINE_COUNT = SLOT_LINES.length;

/**
 * The strip every reel runs on: the symbols dealt out round by round, so the rare ones
 * sit apart rather than in a block. Built once, and the same on every reel.
 */
function buildStrip(): readonly number[] {
  const remaining = [...SLOT_WEIGHTS];
  const strip: number[] = [];
  while (strip.length < SLOT_STRIP_LENGTH) {
    for (let symbol = SLOT_SYMBOLS.length - 1; symbol >= 0; symbol -= 1) {
      if ((remaining[symbol] as number) > 0) {
        strip.push(symbol);
        remaining[symbol] = (remaining[symbol] as number) - 1;
      }
    }
  }
  return Object.freeze(strip);
}

export const SLOT_STRIP = buildStrip();

/** The chance of a given symbol landing on any one cell. */
export function slotSymbolChance(symbol: number): number {
  const weight = SLOT_WEIGHTS[symbol];
  if (weight === undefined) throw new RangeError(`unknown slot symbol ${symbol}`);
  return weight / SLOT_STRIP_LENGTH;
}

/**
 * What the machine returns per coin staked, for a paytable.
 *
 * A line's chance of paying does not depend on the other lines, so the whole machine is
 * ten times what one line returns — and because the table is quoted against the stake
 * rather than a tenth of it, the ten lines are already paid for.
 */
function tableReturn(table: readonly (readonly number[])[]): number {
  const perLine = table.reduce((total, pays, symbol) => {
    const p = slotSymbolChance(symbol);
    const three = p ** 3 * (1 - p) * (pays[0] as number);
    const four = p ** 4 * (1 - p) * (pays[1] as number);
    const five = p ** 5 * (pays[2] as number);
    return total + three + four + five;
  }, 0);
  return perLine * SLOT_LINE_COUNT;
}

function buildPaytable(rtp: number): readonly (readonly number[])[] {
  const scale = rtp / tableReturn(SHAPE);
  return Object.freeze(
    SHAPE.map((pays) => Object.freeze(pays.map((pay) => Math.round(pay * scale * 100) / 100))),
  );
}

const PAYTABLE = buildPaytable(SLOT_RTP);

/** `slotPaytable()[symbol][matches - 3]`, in multiples of the spin's stake. */
export function slotPaytable(): readonly (readonly number[])[] {
  return PAYTABLE;
}

/** What the rounded table actually returns. */
export function slotRtp(): number {
  return tableReturn(PAYTABLE);
}

export interface SlotSpin {
  /** Where each reel stopped on the strip. */
  stops: number[];
  /** `grid[row][reel]`, the three rows on show. */
  grid: number[][];
}

export function slotSpin(seeds: SeedTriple): SlotSpin {
  const stream = byteStream(seeds.serverSeed, seeds.clientSeed, seeds.nonce);
  const stops = Array.from({ length: SLOT_REELS }, () => unbiasedInt(stream, SLOT_STRIP_LENGTH));
  const grid = Array.from({ length: SLOT_ROWS }, (_, row) =>
    stops.map((stop) => SLOT_STRIP[(stop + row) % SLOT_STRIP_LENGTH] as number),
  );
  return { stops, grid };
}

export interface SlotLineWin {
  line: number;
  symbol: number;
  matches: number;
  multiplier: number;
}

/** Every line that pays, left to right from the first reel. */
export function slotLineWins(grid: number[][]): SlotLineWin[] {
  const wins: SlotLineWin[] = [];

  SLOT_LINES.forEach((line, index) => {
    const symbol = (grid[line[0] as number] as number[])[0] as number;
    let matches = 1;
    while (matches < SLOT_REELS) {
      const cell = (grid[line[matches] as number] as number[])[matches] as number;
      if (cell !== symbol) break;
      matches += 1;
    }
    if (matches < SLOT_MIN_MATCH) return;

    const multiplier = (PAYTABLE[symbol] as number[])[matches - SLOT_MIN_MATCH] as number;
    if (multiplier > 0) wins.push({ line: index, symbol, matches, multiplier });
  });

  return wins;
}

/** One stake buys all ten lines, and every line that paid adds to the same spin. */
export function slotPayout(stake: bigint, wins: SlotLineWin[]): bigint {
  const total = wins.reduce((sum, win) => sum + win.multiplier, 0);
  return (stake * BigInt(Math.round(total * 100))) / 100n;
}

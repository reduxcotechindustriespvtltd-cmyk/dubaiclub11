import { byteStream, unbiasedInt } from '../fair/bytes.js';
import type { SeedTriple } from '../types.js';

/**
 * The slot machines.
 *
 * One engine, several cabinets. Every reel on a machine runs the same strip, so a symbol
 * has the same chance in every column and the return can be worked out exactly instead
 * of estimated: a line pays when its first `minMatch` or more reels share a symbol, and
 * because a line takes one cell from each reel, and the reels stop independently, those
 * are independent draws. `machineReturn` adds that up over the whole paytable.
 *
 * A paytable is written as a shape — what each symbol is worth relative to the others —
 * and then scaled so the whole machine returns the RTP the cabinet is configured for.
 * Rounding the scaled figures to two decimals moves the return by a fraction of a
 * percent, so the published figure is recomputed from the rounded table rather than
 * assumed.
 *
 * Desert Gold keeps the plain `slot*` names it has always had, so nothing that already
 * calls them has to know machines exist. Every other cabinet goes through the `*On`
 * functions with its own definition.
 */

/** What a cabinet is, before the strip and the paytable are worked out from it. */
export interface SlotMachineSpec {
  id: string;
  name: string;
  reels: number;
  rows: number;
  /** The fewest matching reels, from the left, that pay anything. */
  minMatch: number;
  symbols: readonly string[];
  /** Strip positions per symbol, richest symbol first. Its sum is the strip length. */
  weights: readonly number[];
  /** Which row each reel contributes to a line, left to right. */
  lines: readonly (readonly number[])[];
  /**
   * Relative worth, `shape[symbol][matches - minMatch]`. Scaled to the RTP below, so
   * only the ratios here matter — the absolute figures are set by the scaling.
   */
  shape: readonly (readonly number[])[];
  rtp: number;
}

/** A cabinet with everything derived from its spec worked out. */
export interface SlotMachine extends SlotMachineSpec {
  stripLength: number;
  strip: readonly number[];
  /** `paytable[symbol][matches - minMatch]`, in multiples of the spin's stake. */
  paytable: readonly (readonly number[])[];
  /** What the rounded paytable actually returns, as opposed to what was asked for. */
  actualRtp: number;
}

/**
 * The strip every reel runs on: the symbols dealt out round by round, commonest first,
 * so the rare ones end up spread along it rather than sitting in a block.
 */
function buildStrip(weights: readonly number[], length: number): readonly number[] {
  const remaining = [...weights];
  const strip: number[] = [];
  while (strip.length < length) {
    for (let symbol = weights.length - 1; symbol >= 0; symbol -= 1) {
      if ((remaining[symbol] as number) > 0) {
        strip.push(symbol);
        remaining[symbol] = (remaining[symbol] as number) - 1;
      }
    }
  }
  return Object.freeze(strip);
}

/**
 * What a machine returns per coin staked, for a paytable.
 *
 * A line's chance of paying does not depend on the other lines, so the whole machine is
 * its line count times what one line returns — and because the table is quoted against
 * the whole stake rather than a fraction of it, every line is already paid for.
 *
 * Exactly `k` matches means the first `k` reels share the symbol and the next one does
 * not; a win across every reel has no next one to differ, so it carries no `(1 - p)`.
 */
function machineReturn(
  spec: SlotMachineSpec,
  stripLength: number,
  table: readonly (readonly number[])[],
): number {
  const perLine = table.reduce((total, pays, symbol) => {
    const p = (spec.weights[symbol] as number) / stripLength;
    let symbolReturn = 0;
    for (let matches = spec.minMatch; matches <= spec.reels; matches += 1) {
      const chance = matches === spec.reels ? p ** matches : p ** matches * (1 - p);
      symbolReturn += chance * (pays[matches - spec.minMatch] as number);
    }
    return total + symbolReturn;
  }, 0);
  return perLine * spec.lines.length;
}

/** Works a spec up into a machine: strip, paytable scaled to its RTP, and the truth about it. */
export function defineSlotMachine(spec: SlotMachineSpec): SlotMachine {
  const stripLength = spec.weights.reduce((total, weight) => total + weight, 0);

  const scale = spec.rtp / machineReturn(spec, stripLength, spec.shape);
  const paytable = Object.freeze(
    spec.shape.map((pays) => Object.freeze(pays.map((pay) => Math.round(pay * scale * 100) / 100))),
  );

  return Object.freeze({
    ...spec,
    symbols: Object.freeze([...spec.symbols]),
    weights: Object.freeze([...spec.weights]),
    lines: Object.freeze(spec.lines.map((line) => Object.freeze([...line]))),
    shape: Object.freeze(spec.shape.map((pays) => Object.freeze([...pays]))),
    stripLength,
    strip: buildStrip(spec.weights, stripLength),
    paytable,
    actualRtp: machineReturn(spec, stripLength, paytable),
  });
}

/* ------------------------------- the cabinets ------------------------------- */

/** Five reels, three rows, ten lines. The original machine. */
export const DESERT_GOLD = defineSlotMachine({
  id: 'desert-gold',
  name: 'Desert Gold',
  reels: 5,
  rows: 3,
  minMatch: 3,
  symbols: ['SEVEN', 'GEM', 'CROWN', 'LAMP', 'CAMEL', 'ACE', 'KING', 'QUEEN'],
  weights: [1, 2, 3, 4, 5, 7, 8, 10],
  lines: [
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
  ],
  shape: [
    [10, 50, 500],
    [8, 30, 250],
    [5, 20, 150],
    [4, 12, 80],
    [3, 8, 50],
    [2, 5, 25],
    [1.5, 4, 20],
    [1, 3, 15],
  ],
  rtp: 0.96,
});

/**
 * Fruit Blast: three reels, three rows, five lines.
 *
 * A classic cabinet, and the gentlest of the four: with only three reels every win is a
 * full line, so something pays far more often than on the five-reel machines — and
 * because the same return is spread over those frequent wins, each one is smaller.
 */
export const FRUIT_BLAST = defineSlotMachine({
  id: 'fruit-blast',
  name: 'Fruit Blast',
  reels: 3,
  rows: 3,
  minMatch: 3,
  symbols: ['SEVEN', 'BELL', 'MELON', 'GRAPE', 'ORANGE', 'CHERRY'],
  weights: [1, 2, 3, 4, 5, 6],
  lines: [
    [1, 1, 1],
    [0, 0, 0],
    [2, 2, 2],
    [0, 1, 2],
    [2, 1, 0],
  ],
  shape: [[120], [60], [30], [16], [10], [6]],
  rtp: 0.96,
});

/**
 * Temple Riches: five reels, three rows, twenty lines.
 *
 * Twice Desert Gold's lines on the same grid, so a spin touches most of the board and
 * two or three lines paying at once is ordinary rather than remarkable. The stake still
 * buys every line, so each line is worth proportionally less.
 */
export const TEMPLE_RICHES = defineSlotMachine({
  id: 'temple-riches',
  name: 'Temple Riches',
  reels: 5,
  rows: 3,
  minMatch: 3,
  symbols: ['IDOL', 'TIGER', 'SNAKE', 'MASK', 'COIN', 'ACE', 'KING', 'QUEEN', 'JACK'],
  weights: [1, 2, 3, 4, 5, 6, 7, 8, 9],
  lines: [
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
    [1, 2, 1, 2, 1],
    [0, 1, 1, 1, 0],
    [2, 1, 1, 1, 2],
    [0, 1, 0, 1, 0],
    [2, 1, 2, 1, 2],
    [1, 1, 0, 1, 1],
    [1, 1, 2, 1, 1],
    [0, 2, 0, 2, 0],
    [2, 0, 2, 0, 2],
    [0, 2, 1, 2, 0],
  ],
  shape: [
    [12, 60, 600],
    [9, 36, 300],
    [6, 24, 180],
    [4, 14, 95],
    [3, 9, 60],
    [2, 6, 30],
    [1.5, 4, 22],
    [1.2, 3.5, 18],
    [1, 3, 15],
  ],
  rtp: 0.96,
});

/**
 * Neon 777: five reels, four rows, ten lines.
 *
 * The volatile one. Its top symbol is rarer than any other machine's and pays far more
 * for it, so most spins return nothing and the ones that do land are large. The fourth
 * row is there to be seen rather than to add lines — the extra cells make the near
 * misses visible.
 */
export const NEON_777 = defineSlotMachine({
  id: 'neon-777',
  name: 'Neon 777',
  reels: 5,
  rows: 4,
  minMatch: 3,
  symbols: ['TRIPLE_SEVEN', 'DIAMOND', 'STAR', 'BAR', 'BELL', 'CHERRY', 'LEMON'],
  weights: [1, 2, 4, 6, 9, 12, 16],
  lines: [
    [1, 1, 1, 1, 1],
    [2, 2, 2, 2, 2],
    [0, 0, 0, 0, 0],
    [3, 3, 3, 3, 3],
    [0, 1, 2, 1, 0],
    [3, 2, 1, 2, 3],
    [1, 2, 3, 2, 1],
    [2, 1, 0, 1, 2],
    [0, 1, 1, 1, 0],
    [3, 2, 2, 2, 3],
  ],
  shape: [
    [25, 200, 3000],
    [12, 80, 900],
    [6, 30, 300],
    [3, 12, 110],
    [2, 7, 50],
    [1.5, 4, 25],
    [1, 3, 16],
  ],
  rtp: 0.96,
});

export const SLOT_MACHINES: readonly SlotMachine[] = Object.freeze([
  DESERT_GOLD,
  FRUIT_BLAST,
  TEMPLE_RICHES,
  NEON_777,
]);

const BY_ID = new Map(SLOT_MACHINES.map((machine) => [machine.id, machine] as const));

export const SLOT_MACHINE_IDS: readonly string[] = Object.freeze(
  SLOT_MACHINES.map((machine) => machine.id),
);

/** The cabinet with this id. Throws rather than quietly settling a bet on the wrong machine. */
export function slotMachine(id: string): SlotMachine {
  const machine = BY_ID.get(id);
  if (!machine) throw new RangeError(`unknown slot machine ${id}`);
  return machine;
}

/**
 * The same cabinet, priced at a different return.
 *
 * Only the paytable changes. The strip, the reel count, the rows and the lines are the
 * spec's own, so a given set of seeds stops the reels in exactly the same place whatever
 * return is asked for — what differs is what those stopped reels pay. That is what keeps
 * a spin checkable: the result is still the published draw, and the price it settled at
 * is recorded on the bet.
 *
 * Built once per (cabinet, return) pair and kept, because a paytable is pure arithmetic
 * over a spec and rebuilding it on every spin would be work done to reach the same answer.
 */
const AT_RTP = new Map<string, SlotMachine>();

export function slotMachineAt(id: string, rtp: number): SlotMachine {
  const base = slotMachine(id);
  if (rtp === base.rtp) return base;

  const key = `${id}@${rtp}`;
  const existing = AT_RTP.get(key);
  if (existing) return existing;

  const rebuilt = defineSlotMachine({
    id: base.id,
    name: base.name,
    reels: base.reels,
    rows: base.rows,
    minMatch: base.minMatch,
    symbols: base.symbols,
    weights: base.weights,
    lines: base.lines,
    shape: base.shape,
    rtp,
  });
  AT_RTP.set(key, rebuilt);
  return rebuilt;
}

/* ------------------------------- playing one ------------------------------- */

export interface SlotSpin {
  /** Where each reel stopped on the strip. */
  stops: number[];
  /** `grid[row][reel]`, the rows on show. */
  grid: number[][];
}

export interface SlotLineWin {
  line: number;
  symbol: number;
  matches: number;
  multiplier: number;
}

/** The chance of a given symbol landing on any one cell of a machine. */
export function slotSymbolChanceOn(machine: SlotMachine, symbol: number): number {
  const weight = machine.weights[symbol];
  if (weight === undefined) throw new RangeError(`unknown slot symbol ${symbol}`);
  return weight / machine.stripLength;
}

export function slotSpinOn(machine: SlotMachine, seeds: SeedTriple): SlotSpin {
  const stream = byteStream(seeds.serverSeed, seeds.clientSeed, seeds.nonce);
  const stops = Array.from({ length: machine.reels }, () =>
    unbiasedInt(stream, machine.stripLength),
  );
  const grid = Array.from({ length: machine.rows }, (_, row) =>
    stops.map((stop) => machine.strip[(stop + row) % machine.stripLength] as number),
  );
  return { stops, grid };
}

/** Every line that pays, left to right from the first reel. */
export function slotLineWinsOn(machine: SlotMachine, grid: number[][]): SlotLineWin[] {
  const wins: SlotLineWin[] = [];

  machine.lines.forEach((line, index) => {
    const symbol = (grid[line[0] as number] as number[])[0] as number;
    let matches = 1;
    while (matches < machine.reels) {
      const cell = (grid[line[matches] as number] as number[])[matches] as number;
      if (cell !== symbol) break;
      matches += 1;
    }
    if (matches < machine.minMatch) return;

    const multiplier = (machine.paytable[symbol] as number[])[matches - machine.minMatch] as number;
    if (multiplier > 0) wins.push({ line: index, symbol, matches, multiplier });
  });

  return wins;
}

/** One stake buys every line, and every line that paid adds to the same spin. */
export function slotPayoutOn(stake: bigint, wins: SlotLineWin[]): bigint {
  const total = wins.reduce((sum, win) => sum + win.multiplier, 0);
  return (stake * BigInt(Math.round(total * 100))) / 100n;
}

/* --------------------------- Desert Gold, by name --------------------------- */
// The names the machine had before there was more than one of them.

export const SLOT_REELS = DESERT_GOLD.reels;
export const SLOT_ROWS = DESERT_GOLD.rows;
export const SLOT_STRIP_LENGTH = DESERT_GOLD.stripLength;
export const SLOT_RTP = DESERT_GOLD.rtp;
export const SLOT_MIN_MATCH = DESERT_GOLD.minMatch;
export const SLOT_SYMBOLS = DESERT_GOLD.symbols as readonly [
  'SEVEN',
  'GEM',
  'CROWN',
  'LAMP',
  'CAMEL',
  'ACE',
  'KING',
  'QUEEN',
];
export type SlotSymbol = (typeof SLOT_SYMBOLS)[number];
export const SLOT_WEIGHTS = DESERT_GOLD.weights;
export const SLOT_LINES = DESERT_GOLD.lines;
export const SLOT_LINE_COUNT = DESERT_GOLD.lines.length;
export const SLOT_STRIP = DESERT_GOLD.strip;

export const slotSymbolChance = (symbol: number) => slotSymbolChanceOn(DESERT_GOLD, symbol);
export const slotPaytable = () => DESERT_GOLD.paytable;
export const slotRtp = () => DESERT_GOLD.actualRtp;
export const slotSpin = (seeds: SeedTriple) => slotSpinOn(DESERT_GOLD, seeds);
export const slotLineWins = (grid: number[][]) => slotLineWinsOn(DESERT_GOLD, grid);
export const slotPayout = (stake: bigint, wins: SlotLineWin[]) => slotPayoutOn(stake, wins);

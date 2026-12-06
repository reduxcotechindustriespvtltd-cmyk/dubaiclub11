import { describe, expect, it } from 'vitest';
import {
  DESERT_GOLD,
  SLOT_MACHINES,
  SLOT_MACHINE_IDS,
  defineSlotMachine,
  slotLineWinsOn,
  slotMachine,
  slotPayoutOn,
  slotSpinOn,
  slotSymbolChanceOn,
  type SlotMachine,
} from '../src/index.js';

const SEED = 'c'.repeat(64);
const seedsAt = (nonce: number) => ({ serverSeed: SEED, clientSeed: 'player', nonce });

/** Close enough for a figure that has been scaled and then rounded to two decimals. */
const TOLERANCE = 0.005;

describe('slot machines', () => {
  it('offers every cabinet by id, and refuses one that does not exist', () => {
    expect(SLOT_MACHINE_IDS).toEqual(['desert-gold', 'fruit-blast', 'temple-riches', 'neon-777']);
    for (const id of SLOT_MACHINE_IDS) expect(slotMachine(id).id).toBe(id);
    expect(() => slotMachine('no-such-machine')).toThrow(RangeError);
  });

  it('still describes Desert Gold exactly as it always did', () => {
    expect(DESERT_GOLD.reels).toBe(5);
    expect(DESERT_GOLD.rows).toBe(3);
    expect(DESERT_GOLD.lines).toHaveLength(10);
    expect(DESERT_GOLD.stripLength).toBe(40);
    // The figures the machine paid before there was more than one cabinet. Pinned here
    // so a change to the shared engine cannot quietly reprice a live game.
    expect(DESERT_GOLD.paytable[0]).toEqual([10.53, 52.63, 526.27]);
  });

  describe.each(SLOT_MACHINES.map((machine) => [machine.id, machine] as const))(
    '%s',
    (_id, machine: SlotMachine) => {
      it('is described consistently with itself', () => {
        expect(machine.weights).toHaveLength(machine.symbols.length);
        expect(machine.paytable).toHaveLength(machine.symbols.length);
        expect(machine.strip).toHaveLength(machine.stripLength);
        expect(machine.stripLength).toBe(
          machine.weights.reduce((total, weight) => total + weight, 0),
        );

        // A run of every length from minMatch to the last reel is priced.
        const runs = machine.reels - machine.minMatch + 1;
        for (const pays of machine.paytable) expect(pays).toHaveLength(runs);

        // The strip holds each symbol exactly as often as its weight says.
        machine.weights.forEach((weight, symbol) => {
          expect(machine.strip.filter((cell) => cell === symbol)).toHaveLength(weight);
          expect(slotSymbolChanceOn(machine, symbol)).toBeCloseTo(weight / machine.stripLength, 10);
        });
        expect(() => slotSymbolChanceOn(machine, machine.symbols.length)).toThrow(RangeError);
      });

      it('runs every line across the reels, over the rows it has, and no line twice', () => {
        for (const line of machine.lines) {
          expect(line).toHaveLength(machine.reels);
          for (const row of line) {
            expect(row).toBeGreaterThanOrEqual(0);
            expect(row).toBeLessThan(machine.rows);
          }
        }
        expect(new Set(machine.lines.map((line) => line.join('-'))).size).toBe(
          machine.lines.length,
        );
      });

      it('pays the rarer symbol more, at every run length', () => {
        for (let symbol = 1; symbol < machine.symbols.length; symbol += 1) {
          const rarer = machine.paytable[symbol - 1] as number[];
          const commoner = machine.paytable[symbol] as number[];
          rarer.forEach((pay, run) => expect(pay).toBeGreaterThan(commoner[run] as number));
        }
      });

      it('returns what it publishes', () => {
        // The configured figure, and what the rounded table it actually pays against
        // comes to. The second is the one published, so they have to agree.
        expect(Math.abs(machine.actualRtp - machine.rtp)).toBeLessThan(TOLERANCE);
      });

      it('draws a stop per reel and shows them, and the same seeds give the same spin', () => {
        const { stops, grid } = slotSpinOn(machine, seedsAt(1));
        expect(stops).toHaveLength(machine.reels);
        expect(grid).toHaveLength(machine.rows);
        grid.forEach((row, at) => {
          expect(row).toHaveLength(machine.reels);
          row.forEach((cell, reel) => {
            expect(cell).toBe(machine.strip[((stops[reel] as number) + at) % machine.stripLength]);
          });
        });
        expect(slotSpinOn(machine, seedsAt(1))).toEqual(slotSpinOn(machine, seedsAt(1)));
      });

      it('pays a full board on every line, and nothing on a board that never matches', () => {
        const full = Array.from(
          { length: machine.rows },
          () => Array(machine.reels).fill(0) as number[],
        );
        const wins = slotLineWinsOn(machine, full);
        expect(wins).toHaveLength(machine.lines.length);
        expect(wins.every((win) => win.matches === machine.reels)).toBe(true);

        const top = (machine.paytable[0] as number[])[machine.reels - machine.minMatch] as number;
        expect(slotPayoutOn(100n, wins)).toBe(
          (100n * BigInt(Math.round(top * machine.lines.length * 100))) / 100n,
        );

        // Reel two never matches reel one, whichever row a line takes.
        const dead = Array.from({ length: machine.rows }, () =>
          Array.from({ length: machine.reels }, (_, reel) => reel % 2),
        );
        expect(slotLineWinsOn(machine, dead)).toEqual([]);
        expect(slotPayoutOn(100n, [])).toBe(0n);
      });

      it('pays a run from the left and never from anywhere else', () => {
        // A board where the last two reels share a symbol the first three do not.
        const planted = Array.from({ length: machine.rows }, () =>
          Array.from({ length: machine.reels }, (_, reel) => (reel < machine.reels - 2 ? 1 : 0)),
        );
        // On a three-reel cabinet that leaves one leading cell, which cannot be a run.
        const wins = slotLineWinsOn(machine, planted);
        expect(wins.every((win) => win.symbol !== 0)).toBe(true);
      });
    },
  );

  it('pays what the published return says, counted out over a long run', () => {
    for (const machine of SLOT_MACHINES) {
      let returned = 0n;
      const rounds = 40_000;
      for (let nonce = 0; nonce < rounds; nonce += 1) {
        const wins = slotLineWinsOn(machine, slotSpinOn(machine, seedsAt(nonce)).grid);
        returned += slotPayoutOn(1_000n, wins);
      }
      // High-variance by design, Neon most of all: this only has to show each cabinet
      // pays roughly what it claims rather than a figure of a different order.
      const measured = Number(returned) / (rounds * 1_000);
      expect(measured).toBeGreaterThan(0.6);
      expect(measured).toBeLessThan(1.4);
    }
  });

  it('scales any shape to the return it is given', () => {
    // Two cabinets alike but for the return asked of them: the richer one pays more for
    // the same symbol, and both report back what they were asked for.
    const spec = {
      id: 'test',
      name: 'Test',
      reels: 3,
      rows: 3,
      minMatch: 3,
      symbols: ['A', 'B'],
      weights: [2, 8],
      lines: [[1, 1, 1]],
      shape: [[10], [2]],
    };
    const lean = defineSlotMachine({ ...spec, rtp: 0.5 });
    const rich = defineSlotMachine({ ...spec, rtp: 0.95 });

    expect(Math.abs(lean.actualRtp - 0.5)).toBeLessThan(TOLERANCE);
    expect(Math.abs(rich.actualRtp - 0.95)).toBeLessThan(TOLERANCE);
    expect((rich.paytable[0] as number[])[0] as number).toBeGreaterThan(
      (lean.paytable[0] as number[])[0] as number,
    );
  });
});

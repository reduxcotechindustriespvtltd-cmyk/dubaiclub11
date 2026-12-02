import { describe, expect, it } from 'vitest';
import { byteStream, unbiasedInt } from '../src/fair/bytes.js';
import {
  TOWER_DIFFICULTIES,
  TOWER_SHAPES,
  assertTowerLevel,
  towerClimb,
  towerLadder,
  towerLayout,
  towerMultiplier,
  towerPayout,
  towerRtp,
  towerSafeChance,
  towerShape,
  type TowerDifficulty,
} from '../src/games/tower.js';
import {
  FORTUNE_SEGMENT_COUNTS,
  assertFortuneSegments,
  fortunePayout,
  fortuneRtp,
  fortuneSpin,
  fortuneTable,
  type FortuneRisk,
} from '../src/games/fortune.js';
import { DECK_SIZE, cardName, cardRank, cardSuit, shuffledDeck } from '../src/games/cards.js';
import {
  andarBaharChance,
  andarBaharDeal,
  andarBaharFromDeck,
  andarBaharMultiplier,
  andarBaharPayout,
  andarBaharRtp,
} from '../src/games/andar-bahar.js';
import {
  dragonTigerChance,
  dragonTigerDeal,
  dragonTigerMultiplier,
  dragonTigerPayout,
  dragonTigerRtp,
} from '../src/games/dragon-tiger.js';
import {
  ROULETTE_POCKETS,
  ROULETTE_RTP,
  ROULETTE_WHEEL,
  assertRouletteBet,
  isRed,
  rouletteBetPayout,
  rouletteCoverage,
  rouletteMultiplier,
  roulettePayout,
  rouletteSpin,
  rouletteWins,
  type RouletteBet,
} from '../src/games/roulette.js';
import {
  lucky7Chance,
  lucky7Multiplier,
  lucky7Outcome,
  lucky7Payout,
  lucky7Roll,
  lucky7Rtp,
} from '../src/games/lucky7.js';
import {
  SLOT_LINES,
  SLOT_LINE_COUNT,
  SLOT_REELS,
  SLOT_ROWS,
  SLOT_STRIP,
  SLOT_STRIP_LENGTH,
  SLOT_SYMBOLS,
  SLOT_WEIGHTS,
  slotLineWins,
  slotPaytable,
  slotPayout,
  slotRtp,
  slotSpin,
  slotSymbolChance,
} from '../src/games/slot.js';

const SEEDS = { serverSeed: 'b'.repeat(64), clientSeed: 'player-two', nonce: 1 };
const seedsAt = (nonce: number) => ({ ...SEEDS, nonce });

/** Every game here is built to return 99% (97.3% for roulette) on every bet it offers. */
const TOLERANCE = 0.005;

describe('unbiased integers', () => {
  it('stays inside the range and repeats for the same seeds', () => {
    const draw = () => unbiasedInt(byteStream(SEEDS.serverSeed, SEEDS.clientSeed, 7), 37);
    const first = draw();
    expect(first).toBe(draw());
    expect(first).toBeGreaterThanOrEqual(0);
    expect(first).toBeLessThan(37);
  });

  it('covers its whole range', () => {
    const seen = new Set<number>();
    for (let nonce = 0; nonce < 400; nonce += 1) {
      seen.add(unbiasedInt(byteStream(SEEDS.serverSeed, SEEDS.clientSeed, nonce), 6));
    }
    expect(seen.size).toBe(6);
  });

  it('refuses a size it cannot draw without bias', () => {
    const stream = byteStream(SEEDS.serverSeed, SEEDS.clientSeed, 1);
    expect(() => unbiasedInt(stream, 0)).toThrow(RangeError);
    expect(() => unbiasedInt(stream, 2 ** 25)).toThrow(RangeError);
    expect(() => unbiasedInt(stream, 1.5)).toThrow(RangeError);
  });
});

describe('dragon tower', () => {
  it('pays the configured return at every height of every tower', () => {
    for (const difficulty of TOWER_DIFFICULTIES) {
      const { rows } = towerShape(difficulty);
      for (let level = 1; level <= rows; level += 1) {
        expect(towerRtp(difficulty, level)).toBeCloseTo(0.99, 2);
        expect(Math.abs(towerRtp(difficulty, level) - 0.99)).toBeLessThan(TOLERANCE);
      }
    }
  });

  it('climbs a ladder that grows with the odds against it', () => {
    const ladder = towerLadder('HARD');
    expect(ladder).toHaveLength(TOWER_SHAPES.HARD.rows);
    expect(ladder[0]).toBe(1.98);
    expect(ladder[1]).toBe(3.96);
    expect(towerSafeChance('EXPERT')).toBeCloseTo(1 / 3, 10);
  });

  it('rejects a difficulty or a level that does not exist', () => {
    expect(() => towerShape('GENTLE' as TowerDifficulty)).toThrow(RangeError);
    expect(() => assertTowerLevel('MASTER', 6)).toThrow(RangeError);
    expect(() => assertTowerLevel('EASY', 0)).toThrow(RangeError);
    expect(() => towerMultiplier('EASY', 1.5)).toThrow(RangeError);
  });

  it('lays out one safe tile per row, fixed by the seeds', () => {
    const layout = towerLayout(SEEDS, 'MASTER');
    expect(layout).toHaveLength(TOWER_SHAPES.MASTER.rows);
    for (const row of layout) {
      expect(row).toHaveLength(TOWER_SHAPES.MASTER.safe);
      expect(row[0]).toBeGreaterThanOrEqual(0);
      expect(row[0]).toBeLessThan(TOWER_SHAPES.MASTER.tiles);
    }
    expect(towerLayout(SEEDS, 'MASTER')).toEqual(layout);
  });

  it('stops the climb at the first row that was not safe', () => {
    const layout = [[0], [1], [0]];
    expect(towerClimb(layout, [0, 1, 0], 'HARD')).toEqual({ cleared: 3, failedRow: null });
    expect(towerClimb(layout, [0, 0], 'HARD')).toEqual({ cleared: 1, failedRow: 1 });
    expect(towerClimb(layout, [1], 'HARD')).toEqual({ cleared: 0, failedRow: 0 });
  });

  it('refuses a path that is not a path up this tower', () => {
    const layout = towerLayout(SEEDS, 'HARD');
    expect(() => towerClimb(layout, [], 'HARD')).toThrow(RangeError);
    expect(() => towerClimb(layout, Array(9).fill(0), 'HARD')).toThrow(RangeError);
    expect(() => towerClimb(layout, [4], 'HARD')).toThrow(RangeError);
    expect(() => towerClimb(layout, [0.5], 'HARD')).toThrow(RangeError);
  });

  it('pays the cleared height and nothing at all for a climb that fell', () => {
    expect(towerPayout(1_000n, 'HARD', { cleared: 2, failedRow: null })).toBe(3_960n);
    expect(towerPayout(1_000n, 'HARD', { cleared: 1, failedRow: 1 })).toBe(0n);
    expect(towerPayout(1_000n, 'HARD', { cleared: 0, failedRow: null })).toBe(0n);
  });
});

describe('fortune wheel', () => {
  it('returns the configured share however the wheel is shaped', () => {
    for (const segments of FORTUNE_SEGMENT_COUNTS) {
      for (const risk of ['LOW', 'MEDIUM', 'HIGH'] as FortuneRisk[]) {
        expect(Math.abs(fortuneRtp(segments, risk) - 0.99)).toBeLessThan(TOLERANCE);
        expect(fortuneTable(segments, risk)).toHaveLength(segments);
      }
    }
  });

  it('puts more of the return into fewer segments as the risk rises', () => {
    const paying = (risk: FortuneRisk) => fortuneTable(40, risk).filter((value) => value > 0).length;
    expect(paying('LOW')).toBeGreaterThan(paying('MEDIUM'));
    expect(paying('MEDIUM')).toBeGreaterThan(paying('HIGH'));
    expect(Math.max(...fortuneTable(40, 'HIGH'))).toBeGreaterThan(Math.max(...fortuneTable(40, 'LOW')));
  });

  it('hands back the same table every time, and will not let a caller edit it', () => {
    const table = fortuneTable(20, 'MEDIUM');
    expect(fortuneTable(20, 'MEDIUM')).toBe(table);
    expect(() => {
      (table as number[])[0] = 999;
    }).toThrow();
  });

  it('refuses a wheel it does not build', () => {
    expect(() => assertFortuneSegments(13)).toThrow(RangeError);
    expect(() => fortuneTable(10, 'EXTREME' as FortuneRisk)).toThrow(RangeError);
    expect(() => fortuneSpin(SEEDS, 11)).toThrow(RangeError);
    expect(() => fortunePayout(100n, 99, 10, 'LOW')).toThrow(RangeError);
  });

  it('lands on a segment of the wheel it spun, and pays that segment', () => {
    for (let nonce = 0; nonce < 50; nonce += 1) {
      const segment = fortuneSpin(seedsAt(nonce), 20);
      expect(segment).toBeGreaterThanOrEqual(0);
      expect(segment).toBeLessThan(20);
      const expected =
        (1_000n * BigInt(Math.round((fortuneTable(20, 'LOW')[segment] as number) * 100))) / 100n;
      expect(fortunePayout(1_000n, segment, 20, 'LOW')).toBe(expected);
    }
  });

  it('measures the designed return over a long run of spins', () => {
    let staked = 0n;
    let returned = 0n;
    for (let nonce = 0; nonce < 20_000; nonce += 1) {
      const segment = fortuneSpin(seedsAt(nonce), 30);
      staked += 1_000n;
      returned += fortunePayout(1_000n, segment, 30, 'MEDIUM');
    }
    expect(Number(returned) / Number(staked)).toBeCloseTo(0.99, 1);
  });
});

describe('cards', () => {
  it('names every card in the deck', () => {
    expect(cardName(0)).toBe('AS');
    expect(cardName(12)).toBe('KS');
    expect(cardName(51)).toBe('KC');
    expect(cardRank(14)).toBe(1);
    expect(cardSuit(14)).toBe(1);
    expect(() => cardName(52)).toThrow(RangeError);
    expect(() => cardName(-1)).toThrow(RangeError);
  });

  it('shuffles the whole deck, reproducibly', () => {
    const deck = shuffledDeck(SEEDS);
    expect(new Set(deck).size).toBe(DECK_SIZE);
    expect(shuffledDeck(SEEDS)).toEqual(deck);
    expect(shuffledDeck(seedsAt(2))).not.toEqual(deck);
  });
});

describe('andar bahar', () => {
  it('splits the deal between the two sides and nothing else', () => {
    expect(andarBaharChance('ANDAR') + andarBaharChance('BAHAR')).toBeCloseTo(1, 10);
    expect(andarBaharChance('ANDAR')).toBeGreaterThan(andarBaharChance('BAHAR'));
    expect(() => andarBaharChance('MIDDLE' as 'ANDAR')).toThrow(RangeError);
  });

  it('pays the side that is harder to hit more, for the same return', () => {
    expect(andarBaharMultiplier('BAHAR')).toBeGreaterThan(andarBaharMultiplier('ANDAR'));
    expect(Math.abs(andarBaharRtp('ANDAR') - 0.99)).toBeLessThan(TOLERANCE);
    expect(Math.abs(andarBaharRtp('BAHAR') - 0.99)).toBeLessThan(TOLERANCE);
  });

  it('deals alternately from the joker until a rank matches', () => {
    const deal = andarBaharDeal(SEEDS);
    expect(deal.andar.length + deal.bahar.length).toBe(deal.cards);
    const last = (deal.winner === 'ANDAR' ? deal.andar : deal.bahar).at(-1) as number;
    expect(cardRank(last)).toBe(cardRank(deal.joker));
    expect(andarBaharDeal(SEEDS)).toEqual(deal);
  });

  it('gives the first card to andar', () => {
    // Joker is the ace of spades; the first card dealt matches it.
    const deal = andarBaharFromDeck([0, 13, 1, 2]);
    expect(deal.winner).toBe('ANDAR');
    expect(deal.cards).toBe(1);
    expect(deal.bahar).toHaveLength(0);
  });

  it('gives the second to bahar', () => {
    const deal = andarBaharFromDeck([0, 1, 13, 2]);
    expect(deal.winner).toBe('BAHAR');
    expect(deal.cards).toBe(2);
  });

  it('will not deal from a deck that cannot match the joker', () => {
    expect(() => andarBaharFromDeck([0, 1, 2, 3])).toThrow(RangeError);
  });

  it('pays the winning side only', () => {
    const stake = 1_000n;
    const expected = (stake * BigInt(Math.round(andarBaharMultiplier('ANDAR') * 100))) / 100n;
    expect(andarBaharPayout(stake, 'ANDAR', 'ANDAR')).toBe(expected);
    expect(andarBaharPayout(stake, 'ANDAR', 'BAHAR')).toBe(0n);
  });

  it('measures the designed return over a long run of deals', () => {
    let returned = 0n;
    const rounds = 5_000;
    for (let nonce = 0; nonce < rounds; nonce += 1) {
      returned += andarBaharPayout(1_000n, 'ANDAR', andarBaharDeal(seedsAt(nonce)).winner);
    }
    expect(Number(returned) / (rounds * 1_000)).toBeCloseTo(0.99, 1);
  });
});

describe('dragon tiger', () => {
  it('ties once in seventeen hands', () => {
    expect(dragonTigerChance('TIE')).toBeCloseTo(3 / 51, 10);
    expect(dragonTigerChance('DRAGON')).toBeCloseTo(dragonTigerChance('TIGER'), 10);
    expect(() => dragonTigerChance('PHOENIX' as 'TIE')).toThrow(RangeError);
  });

  it('returns the same share on all three bets', () => {
    for (const pick of ['DRAGON', 'TIGER', 'TIE'] as const) {
      expect(Math.abs(dragonTigerRtp(pick) - 0.99)).toBeLessThan(TOLERANCE);
    }
    expect(dragonTigerMultiplier('TIE')).toBeGreaterThan(dragonTigerMultiplier('DRAGON'));
  });

  it('compares two cards off the top of the deck', () => {
    const hand = dragonTigerDeal(SEEDS);
    const difference = cardRank(hand.dragon) - cardRank(hand.tiger);
    const expected = difference === 0 ? 'TIE' : difference > 0 ? 'DRAGON' : 'TIGER';
    expect(hand.winner).toBe(expected);
    expect(dragonTigerDeal(SEEDS)).toEqual(hand);
  });

  it('finds every outcome over a run of hands, and pays only the one that landed', () => {
    const seen = new Set<string>();
    for (let nonce = 0; nonce < 200; nonce += 1) seen.add(dragonTigerDeal(seedsAt(nonce)).winner);
    expect(seen).toEqual(new Set(['DRAGON', 'TIGER', 'TIE']));
    expect(dragonTigerPayout(1_000n, 'TIE', 'TIE')).toBe(16_830n);
    expect(dragonTigerPayout(1_000n, 'TIE', 'DRAGON')).toBe(0n);
  });
});

describe('roulette', () => {
  it('pays every bet the same 36 of 37', () => {
    const bets: RouletteBet[] = [
      { type: 'STRAIGHT', selection: 17, amount: 100n },
      { type: 'RED', amount: 100n },
      { type: 'DOZEN', selection: 2, amount: 100n },
    ];
    for (const bet of bets) {
      const chance = rouletteCoverage(bet) / ROULETTE_POCKETS;
      expect(Math.abs(chance * rouletteMultiplier(bet) - ROULETTE_RTP)).toBeLessThan(TOLERANCE);
    }
    expect(rouletteMultiplier(bets[0] as RouletteBet)).toBe(36);
    expect(rouletteMultiplier(bets[1] as RouletteBet)).toBe(2);
    expect(rouletteMultiplier(bets[2] as RouletteBet)).toBe(3);
  });

  it('lays the wheel out with every pocket on it once', () => {
    expect(new Set(ROULETTE_WHEEL).size).toBe(ROULETTE_POCKETS);
    expect(ROULETTE_WHEEL[0]).toBe(0);
    expect(isRed(32)).toBe(true);
    expect(isRed(15)).toBe(false);
  });

  it('settles each kind of bet against the pocket', () => {
    const cases: Array<[RouletteBet, number, boolean]> = [
      [{ type: 'STRAIGHT', selection: 0, amount: 1n }, 0, true],
      [{ type: 'STRAIGHT', selection: 5, amount: 1n }, 6, false],
      [{ type: 'RED', amount: 1n }, 3, true],
      [{ type: 'BLACK', amount: 1n }, 3, false],
      [{ type: 'BLACK', amount: 1n }, 2, true],
      [{ type: 'ODD', amount: 1n }, 7, true],
      [{ type: 'EVEN', amount: 1n }, 7, false],
      [{ type: 'EVEN', amount: 1n }, 8, true],
      [{ type: 'LOW', amount: 1n }, 18, true],
      [{ type: 'LOW', amount: 1n }, 19, false],
      [{ type: 'HIGH', amount: 1n }, 19, true],
      [{ type: 'DOZEN', selection: 2, amount: 1n }, 13, true],
      [{ type: 'DOZEN', selection: 2, amount: 1n }, 25, false],
      [{ type: 'COLUMN', selection: 1, amount: 1n }, 4, true],
      [{ type: 'COLUMN', selection: 3, amount: 1n }, 4, false],
    ];
    for (const [bet, pocket, expected] of cases) {
      expect(rouletteWins(bet, pocket)).toBe(expected);
    }
  });

  it('loses every outside bet on zero', () => {
    for (const type of ['RED', 'BLACK', 'ODD', 'EVEN', 'LOW', 'HIGH'] as const) {
      expect(rouletteWins({ type, amount: 1n }, 0)).toBe(false);
    }
    expect(rouletteWins({ type: 'DOZEN', selection: 1, amount: 1n }, 0)).toBe(false);
  });

  it('refuses a bet that names nothing it can settle', () => {
    expect(() => assertRouletteBet({ type: 'STRAIGHT', amount: 1n })).toThrow(RangeError);
    expect(() => assertRouletteBet({ type: 'STRAIGHT', selection: 37, amount: 1n })).toThrow(RangeError);
    expect(() => assertRouletteBet({ type: 'DOZEN', selection: 4, amount: 1n })).toThrow(RangeError);
    expect(() => rouletteWins({ type: 'SPLIT' as 'RED', amount: 1n }, 5)).toThrow(RangeError);
  });

  it('settles a table of chips in one spin', () => {
    const bets: RouletteBet[] = [
      { type: 'RED', amount: 100n },
      { type: 'STRAIGHT', selection: 3, amount: 50n },
      { type: 'EVEN', amount: 100n },
    ];
    const { payout, won } = roulettePayout(bets, 3);
    expect(won).toEqual([true, true, false]);
    expect(payout).toBe(200n + 1_800n);
    expect(rouletteBetPayout(bets[2] as RouletteBet, 3)).toBe(0n);
  });

  it('spins a pocket that exists, and keeps spinning the same one for the same seeds', () => {
    const seen = new Set<number>();
    for (let nonce = 0; nonce < 500; nonce += 1) {
      const pocket = rouletteSpin(seedsAt(nonce));
      expect(pocket).toBeGreaterThanOrEqual(0);
      expect(pocket).toBeLessThan(ROULETTE_POCKETS);
      seen.add(pocket);
    }
    expect(seen.size).toBe(ROULETTE_POCKETS);
    expect(rouletteSpin(SEEDS)).toBe(rouletteSpin(SEEDS));
  });
});

describe('lucky 7', () => {
  it('prices each side by how many of the thirty-six totals it covers', () => {
    expect(lucky7Chance('DOWN')).toBeCloseTo(15 / 36, 10);
    expect(lucky7Chance('SEVEN')).toBeCloseTo(6 / 36, 10);
    expect(() => lucky7Chance('ELEVEN' as 'UP')).toThrow(RangeError);
    for (const pick of ['DOWN', 'SEVEN', 'UP'] as const) {
      expect(Math.abs(lucky7Rtp(pick) - 0.99)).toBeLessThan(TOLERANCE);
    }
    expect(lucky7Multiplier('SEVEN')).toBe(5.94);
  });

  it('reads a total as down, seven or up', () => {
    expect(lucky7Outcome(2)).toBe('DOWN');
    expect(lucky7Outcome(7)).toBe('SEVEN');
    expect(lucky7Outcome(12)).toBe('UP');
    expect(lucky7Payout(1_000n, 'UP', 9)).toBe(2_370n);
    expect(lucky7Payout(1_000n, 'UP', 7)).toBe(0n);
  });

  it('rolls two dice that both show a face', () => {
    const totals = new Set<number>();
    for (let nonce = 0; nonce < 300; nonce += 1) {
      const [first, second] = lucky7Roll(seedsAt(nonce));
      expect(first).toBeGreaterThanOrEqual(1);
      expect(first).toBeLessThanOrEqual(6);
      expect(second).toBeGreaterThanOrEqual(1);
      expect(second).toBeLessThanOrEqual(6);
      totals.add(first + second);
    }
    expect(totals.size).toBe(11);
    expect(lucky7Roll(SEEDS)).toEqual(lucky7Roll(SEEDS));
  });
});

describe('desert gold slot', () => {
  it('fills the strip with every symbol at its weight', () => {
    expect(SLOT_STRIP).toHaveLength(SLOT_STRIP_LENGTH);
    SLOT_SYMBOLS.forEach((_, symbol) => {
      expect(SLOT_STRIP.filter((cell) => cell === symbol)).toHaveLength(
        SLOT_WEIGHTS[symbol] as number,
      );
      expect(slotSymbolChance(symbol)).toBeCloseTo(
        (SLOT_WEIGHTS[symbol] as number) / SLOT_STRIP_LENGTH,
        10,
      );
    });
    expect(() => slotSymbolChance(99)).toThrow(RangeError);
  });

  it('returns the configured share of the stake', () => {
    expect(Math.abs(slotRtp() - 0.96)).toBeLessThan(TOLERANCE);
    const table = slotPaytable();
    expect(table).toHaveLength(SLOT_SYMBOLS.length);
    // The rarer the symbol, the more it pays, at every match length.
    for (let symbol = 1; symbol < SLOT_SYMBOLS.length; symbol += 1) {
      for (let matches = 0; matches < 3; matches += 1) {
        expect((table[symbol - 1] as number[])[matches] as number).toBeGreaterThan(
          (table[symbol] as number[])[matches] as number,
        );
      }
    }
  });

  it('draws a stop per reel and shows three rows of them', () => {
    const { stops, grid } = slotSpin(SEEDS);
    expect(stops).toHaveLength(SLOT_REELS);
    expect(grid).toHaveLength(SLOT_ROWS);
    grid.forEach((row, index) => {
      expect(row).toHaveLength(SLOT_REELS);
      row.forEach((cell, reel) => {
        expect(cell).toBe(SLOT_STRIP[((stops[reel] as number) + index) % SLOT_STRIP_LENGTH]);
      });
    });
    expect(slotSpin(SEEDS)).toEqual(slotSpin(SEEDS));
  });

  it('pays a line from the left, and only from the left', () => {
    // Three queens from reel one on the middle line, then two sevens.
    const grid = [
      [1, 1, 1, 1, 1],
      [7, 7, 7, 0, 0],
      [2, 2, 2, 2, 2],
    ];
    const wins = slotLineWins(grid);
    const middle = wins.find((win) => win.line === 0);
    expect(middle).toMatchObject({ symbol: 7, matches: 3 });
    // The two sevens on reels four and five are not a win: they do not start on reel one.
    expect(wins.every((win) => win.symbol !== 0)).toBe(true);
  });

  it('counts every line that pays, and nothing when none do', () => {
    const full = Array.from({ length: SLOT_ROWS }, () => Array(SLOT_REELS).fill(0) as number[]);
    const wins = slotLineWins(full);
    expect(wins).toHaveLength(SLOT_LINE_COUNT);
    expect(wins.every((win) => win.matches === SLOT_REELS)).toBe(true);
    const top = (slotPaytable()[0] as number[])[2] as number;
    expect(slotPayout(100n, wins)).toBe(
      (100n * BigInt(Math.round(top * SLOT_LINE_COUNT * 100))) / 100n,
    );

    // Reel two never matches reel one, whichever row a line takes, so no line pays.
    const dead = Array.from({ length: SLOT_ROWS }, () => [0, 1, 0, 1, 0]);
    expect(slotLineWins(dead)).toEqual([]);
    expect(slotPayout(100n, [])).toBe(0n);
  });

  it('runs every line over three rows and five reels', () => {
    expect(SLOT_LINES).toHaveLength(SLOT_LINE_COUNT);
    for (const line of SLOT_LINES) {
      expect(line).toHaveLength(SLOT_REELS);
      for (const row of line) {
        expect(row).toBeGreaterThanOrEqual(0);
        expect(row).toBeLessThan(SLOT_ROWS);
      }
    }
    expect(new Set(SLOT_LINES.map((line) => line.join(''))).size).toBe(SLOT_LINE_COUNT);
  });

  it('measures the designed return over a long run of spins', () => {
    let returned = 0n;
    const rounds = 40_000;
    for (let nonce = 0; nonce < rounds; nonce += 1) {
      returned += slotPayout(1_000n, slotLineWins(slotSpin(seedsAt(nonce)).grid));
    }
    // High-variance: this only has to show the machine pays roughly what it claims.
    expect(Number(returned) / (rounds * 1_000)).toBeGreaterThan(0.7);
    expect(Number(returned) / (rounds * 1_000)).toBeLessThan(1.3);
  });
});

import { describe, expect, it } from 'vitest';
import {
  COINFLIP_RTP,
  DICE_COUNT,
  HILO_RTP,
  JHANDI_MUNDA_RTP,
  JHANDI_SYMBOLS,
  MAX_STREAK,
  cardRank,
  coinflipChance,
  coinflipFlip,
  coinflipMultiplier,
  coinflipPayout,
  coinflipRtp,
  hiloChance,
  hiloDeal,
  hiloIsPlayable,
  hiloMultiplier,
  hiloOuts,
  hiloPayout,
  hiloRtp,
  jhandiCount,
  jhandiCountChance,
  jhandiMultiplier,
  jhandiPayout,
  jhandiRtp,
  jhandiSymbolIndex,
  jhandiThrow,
  type Rupeeside,
  type HiloPick,
  type JhandiSymbol,
} from '../src/index.js';

const TOLERANCE = 0.005;
const SERVER = 'a'.repeat(64);
const CLIENT = 'player-seed';

const seedsAt = (nonce: number) => ({ serverSeed: SERVER, clientSeed: CLIENT, nonce });

describe('hi-lo', () => {
  it('counts the cards behind every pick, and they account for the whole deck', () => {
    for (let rank = 0; rank <= 12; rank += 1) {
      const total =
        hiloOuts(rank, 'HIGHER') + hiloOuts(rank, 'LOWER') + hiloOuts(rank, 'SAME');
      // Every one of the 51 cards left settles the bet one way or another.
      expect(total).toBe(51);
      expect(hiloChance(rank, 'HIGHER') + hiloChance(rank, 'LOWER') + hiloChance(rank, 'SAME'))
        .toBeCloseTo(1, 10);
    }
  });

  it('leaves an ace nothing to undercut and a king nothing to beat', () => {
    expect(hiloOuts(0, 'LOWER')).toBe(0);
    expect(hiloIsPlayable(0, 'LOWER')).toBe(false);
    expect(hiloIsPlayable(0, 'HIGHER')).toBe(true);
    expect(hiloOuts(12, 'HIGHER')).toBe(0);
    expect(hiloIsPlayable(12, 'HIGHER')).toBe(false);
    expect(hiloIsPlayable(12, 'LOWER')).toBe(true);
    // A chance of nothing has no honest price, so it is refused rather than quoted.
    expect(() => hiloMultiplier(12, 'HIGHER')).toThrow(RangeError);
    expect(() => hiloMultiplier(0, 'LOWER')).toThrow(RangeError);
  });

  it('refuses a rank or a pick that is not on the table', () => {
    expect(() => hiloOuts(13, 'HIGHER')).toThrow(RangeError);
    expect(() => hiloOuts(-1, 'HIGHER')).toThrow(RangeError);
    expect(() => hiloOuts(1.5, 'HIGHER')).toThrow(RangeError);
    expect(() => hiloOuts(5, 'SIDEWAYS' as HiloPick)).toThrow(RangeError);
  });

  it('returns the configured share on every pick that can be played', () => {
    for (let rank = 0; rank <= 12; rank += 1) {
      for (const pick of ['HIGHER', 'LOWER', 'SAME'] as const) {
        if (!hiloIsPlayable(rank, pick)) continue;
        expect(Math.abs(hiloRtp(rank, pick) - HILO_RTP)).toBeLessThan(TOLERANCE);
      }
    }
  });

  it('prices a rarer pick higher than a likelier one', () => {
    // A seven sits in the middle, so higher and lower cost the same and a match costs more.
    expect(hiloMultiplier(6, 'HIGHER')).toBeCloseTo(hiloMultiplier(6, 'LOWER'), 10);
    expect(hiloMultiplier(6, 'SAME')).toBeGreaterThan(hiloMultiplier(6, 'HIGHER'));
    // The further up the deck the base card sits, the dearer a higher card becomes.
    expect(hiloMultiplier(10, 'HIGHER')).toBeGreaterThan(hiloMultiplier(2, 'HIGHER'));
  });

  it('deals two different cards and names the comparison between them', () => {
    for (let nonce = 0; nonce < 200; nonce += 1) {
      const deal = hiloDeal(seedsAt(nonce));
      expect(deal.base).not.toBe(deal.next);
      const difference = cardRank(deal.next) - cardRank(deal.base);
      const expected = difference === 0 ? 'SAME' : difference > 0 ? 'HIGHER' : 'LOWER';
      expect(deal.outcome).toBe(expected);
    }
  });

  it('deals the same hand from the same seeds', () => {
    expect(hiloDeal(seedsAt(7))).toEqual(hiloDeal(seedsAt(7)));
    expect(hiloDeal(seedsAt(7))).not.toEqual(hiloDeal(seedsAt(8)));
  });

  it('pays the pick that landed and nothing else', () => {
    expect(hiloPayout(1_000n, 6, 'HIGHER', 'HIGHER')).toBe(2_103n);
    expect(hiloPayout(1_000n, 6, 'HIGHER', 'LOWER')).toBe(0n);
    expect(hiloPayout(1_000n, 6, 'HIGHER', 'SAME')).toBe(0n);
    // Unplayable even when it would have lost: the bet should never have been accepted.
    expect(() => hiloPayout(1_000n, 12, 'HIGHER', 'LOWER')).toThrow(RangeError);
  });

  it('measures the designed return over a long run of deals', () => {
    let staked = 0n;
    let returned = 0n;
    for (let nonce = 0; nonce < 20_000; nonce += 1) {
      const deal = hiloDeal(seedsAt(nonce));
      const rank = cardRank(deal.base);
      const pick: HiloPick = hiloIsPlayable(rank, 'HIGHER') ? 'HIGHER' : 'LOWER';
      staked += 1_000n;
      returned += hiloPayout(1_000n, rank, pick, deal.outcome);
    }
    expect(Number(returned) / Number(staked)).toBeCloseTo(HILO_RTP, 1);
  });
});

describe('coin flip', () => {
  it('halves the chance and doubles the price with every flip added', () => {
    for (let streak = 1; streak <= MAX_STREAK; streak += 1) {
      expect(coinflipChance(streak)).toBeCloseTo(0.5 ** streak, 12);
    }
    for (let streak = 1; streak < MAX_STREAK; streak += 1) {
      expect(coinflipMultiplier(streak + 1)).toBeCloseTo(coinflipMultiplier(streak) * 2, 6);
    }
  });

  it('returns the configured share at every streak length', () => {
    for (let streak = 1; streak <= MAX_STREAK; streak += 1) {
      expect(Math.abs(coinflipRtp(streak) - COINFLIP_RTP)).toBeLessThan(TOLERANCE);
    }
  });

  it('refuses a streak it does not offer', () => {
    expect(() => coinflipChance(0)).toThrow(RangeError);
    expect(() => coinflipChance(MAX_STREAK + 1)).toThrow(RangeError);
    expect(() => coinflipChance(2.5)).toThrow(RangeError);
    expect(() => coinflipFlip(seedsAt(1), 'HEADS', 0)).toThrow(RangeError);
  });

  it('shows every flip of the round, not just the ones before the miss', () => {
    for (let streak = 1; streak <= 6; streak += 1) {
      const result = coinflipFlip(seedsAt(streak), 'HEADS', streak);
      expect(result.flips).toHaveLength(streak);
      for (const flip of result.flips) expect(['HEADS', 'TAILS']).toContain(flip);
    }
  });

  it('counts the matches up to the first flip that broke the streak', () => {
    for (let nonce = 0; nonce < 300; nonce += 1) {
      const call: Rupeeside = nonce % 2 === 0 ? 'HEADS' : 'TAILS';
      const result = coinflipFlip(seedsAt(nonce), call, 5);
      const expected = result.flips.findIndex((flip) => flip !== call);
      expect(result.matched).toBe(expected === -1 ? 5 : expected);
      expect(result.won).toBe(result.matched === 5);
    }
  });

  it('flips the same round from the same seeds, and a different one otherwise', () => {
    expect(coinflipFlip(seedsAt(3), 'HEADS', 4)).toEqual(coinflipFlip(seedsAt(3), 'HEADS', 4));
    expect(coinflipFlip(seedsAt(3), 'HEADS', 4)).not.toEqual(
      coinflipFlip(seedsAt(4), 'HEADS', 4),
    );
  });

  it('lands either side about half the time', () => {
    let heads = 0;
    const rounds = 20_000;
    for (let nonce = 0; nonce < rounds; nonce += 1) {
      if (coinflipFlip(seedsAt(nonce), 'HEADS', 1).flips[0] === 'HEADS') heads += 1;
    }
    expect(heads / rounds).toBeCloseTo(0.5, 1);
  });

  it('pays only a streak that survived', () => {
    const won = coinflipFlip(seedsAt(11), 'HEADS', 1);
    const call: Rupeeside = won.flips[0] as Rupeeside;
    const result = coinflipFlip(seedsAt(11), call, 1);
    expect(coinflipPayout(1_000n, 1, result)).toBe(1_980n);
    const other: Rupeeside = call === 'HEADS' ? 'TAILS' : 'HEADS';
    expect(coinflipPayout(1_000n, 1, coinflipFlip(seedsAt(11), other, 1))).toBe(0n);
  });

  it('measures the designed return over a long run of flips', () => {
    for (const streak of [1, 2, 3]) {
      let returned = 0n;
      const rounds = 20_000;
      for (let nonce = 0; nonce < rounds; nonce += 1) {
        const result = coinflipFlip(seedsAt(nonce), 'HEADS', streak);
        returned += coinflipPayout(1_000n, streak, result);
      }
      expect(Number(returned) / (rounds * 1_000)).toBeCloseTo(COINFLIP_RTP, 1);
    }
  });
});

describe('jhandi munda', () => {
  it('has six faces and six dice, so a symbol shows once per throw on average', () => {
    expect(JHANDI_SYMBOLS).toHaveLength(6);
    expect(DICE_COUNT).toBe(6);
    let expectedCount = 0;
    let totalChance = 0;
    for (let count = 0; count <= DICE_COUNT; count += 1) {
      totalChance += jhandiCountChance(count);
      expectedCount += count * jhandiCountChance(count);
    }
    expect(totalChance).toBeCloseTo(1, 10);
    // This is the fact the whole paytable rests on: pay k times the stake and the game
    // is exactly break-even, which is why the return is applied as a factor on top.
    expect(expectedCount).toBeCloseTo(1, 10);
  });

  it('returns the configured share, and the same share at every count', () => {
    expect(Math.abs(jhandiRtp() - JHANDI_MUNDA_RTP)).toBeLessThan(TOLERANCE);
    for (let count = 1; count <= DICE_COUNT; count += 1) {
      // Value per die is flat: no count is a better bet than any other.
      expect(jhandiMultiplier(count) / count).toBeCloseTo(JHANDI_MUNDA_RTP, 10);
    }
    expect(jhandiMultiplier(0)).toBe(0);
  });

  it('refuses a count or a symbol that cannot happen', () => {
    expect(() => jhandiCountChance(-1)).toThrow(RangeError);
    expect(() => jhandiCountChance(DICE_COUNT + 1)).toThrow(RangeError);
    expect(() => jhandiMultiplier(1.5)).toThrow(RangeError);
    expect(() => jhandiSymbolIndex('ANCHOR' as JhandiSymbol)).toThrow(RangeError);
  });

  it('throws six dice, every one of them a face of the die', () => {
    for (let nonce = 0; nonce < 200; nonce += 1) {
      const result = jhandiThrow(seedsAt(nonce));
      expect(result.dice).toHaveLength(DICE_COUNT);
      for (const face of result.dice) expect(JHANDI_SYMBOLS).toContain(face);
    }
  });

  it('throws the same dice from the same seeds', () => {
    expect(jhandiThrow(seedsAt(5))).toEqual(jhandiThrow(seedsAt(5)));
    expect(jhandiThrow(seedsAt(5))).not.toEqual(jhandiThrow(seedsAt(6)));
  });

  it('uses all six faces about equally', () => {
    const seen = new Map<JhandiSymbol, number>(JHANDI_SYMBOLS.map((s) => [s, 0]));
    const rounds = 5_000;
    for (let nonce = 0; nonce < rounds; nonce += 1) {
      for (const face of jhandiThrow(seedsAt(nonce)).dice) {
        seen.set(face, (seen.get(face) ?? 0) + 1);
      }
    }
    const throws = rounds * DICE_COUNT;
    for (const face of JHANDI_SYMBOLS) {
      expect((seen.get(face) ?? 0) / throws).toBeCloseTo(1 / 6, 1);
    }
  });

  it('counts the dice showing the symbol and pays in proportion', () => {
    const result = { dice: ['FLAG', 'FLAG', 'HEART', 'CLUB', 'FLAG', 'SPADE'] as JhandiSymbol[] };
    expect(jhandiCount(result, 'FLAG')).toBe(3);
    expect(jhandiCount(result, 'DIAMOND')).toBe(0);
    // 0.98 x 3 on a 1,000 stake.
    expect(jhandiPayout(1_000n, 'FLAG', result)).toBe(2_940n);
    expect(jhandiPayout(1_000n, 'HEART', result)).toBe(980n);
    expect(jhandiPayout(1_000n, 'DIAMOND', result)).toBe(0n);
  });

  it('measures the designed return over a long run of throws', () => {
    for (const symbol of ['HEART', 'FLAG'] as const) {
      let returned = 0n;
      const rounds = 20_000;
      for (let nonce = 0; nonce < rounds; nonce += 1) {
        returned += jhandiPayout(1_000n, symbol, jhandiThrow(seedsAt(nonce)));
      }
      expect(Number(returned) / (rounds * 1_000)).toBeCloseTo(JHANDI_MUNDA_RTP, 1);
    }
  });
});

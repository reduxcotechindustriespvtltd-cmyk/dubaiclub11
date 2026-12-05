import { unbiasedInt } from '../fair/bytes.js';
import { byteStream } from '../fair/bytes.js';
import { binomialPmf } from '../util/combinatorics.js';
import type { SeedTriple } from '../types.js';

/**
 * Jhandi Munda: six dice, each carrying the same six symbols, thrown together. The bet
 * names a symbol and is paid by how many of the dice came up showing it.
 *
 * Played on a street corner this is a banker's game with no edge in it: six dice and six
 * faces means a symbol shows once per throw on average, so paying k times the stake for
 * k dice is exactly break-even. That is why the payout here is `rtp * k` rather than a
 * flat `k` — the configured return is applied to the authentic proportional payout
 * rather than bolted on by shortening one of the counts.
 *
 * Because the expected count is exactly 1, the measured return is `rtp` whatever the
 * player bets on and however the throw falls. There is no count that is better value
 * than another, which is the property a published paytable has to have.
 */
export const JHANDI_MUNDA_RTP = 0.98;

export const JHANDI_SYMBOLS = ['HEART', 'DIAMOND', 'CLUB', 'SPADE', 'FLAG', 'FACE'] as const;

export type JhandiSymbol = (typeof JHANDI_SYMBOLS)[number];

export const DICE_COUNT = 6;

export interface JhandiThrow {
  /** What each of the six dice shows, in the order the seeds threw them. */
  dice: JhandiSymbol[];
}

export function jhandiSymbolIndex(symbol: JhandiSymbol): number {
  const index = JHANDI_SYMBOLS.indexOf(symbol);
  if (index === -1) throw new RangeError(`unknown symbol ${String(symbol)}`);
  return index;
}

/** The exact chance that a throw shows the chosen symbol on exactly `count` dice. */
export function jhandiCountChance(count: number): number {
  if (!Number.isInteger(count) || count < 0 || count > DICE_COUNT) {
    throw new RangeError(`count must be an integer 0-${DICE_COUNT}`);
  }
  return binomialPmf(DICE_COUNT, count, 1 / JHANDI_SYMBOLS.length);
}

/** What a throw showing the symbol `count` times returns for each coin staked. */
export function jhandiMultiplier(count: number, rtp = JHANDI_MUNDA_RTP): number {
  if (!Number.isInteger(count) || count < 0 || count > DICE_COUNT) {
    throw new RangeError(`count must be an integer 0-${DICE_COUNT}`);
  }
  if (count === 0) return 0;
  return Math.floor(rtp * count * 100) / 100;
}

/** The return of the whole paytable, summed over every count the throw can produce. */
export function jhandiRtp(rtp = JHANDI_MUNDA_RTP): number {
  let total = 0;
  for (let count = 0; count <= DICE_COUNT; count += 1) {
    total += jhandiCountChance(count) * jhandiMultiplier(count, rtp);
  }
  return total;
}

export function jhandiThrow(seeds: SeedTriple): JhandiThrow {
  const stream = byteStream(seeds.serverSeed, seeds.clientSeed, seeds.nonce);
  const dice: JhandiSymbol[] = [];
  for (let i = 0; i < DICE_COUNT; i += 1) {
    // Rejection sampling rather than a modulo, so no face is fractionally likelier than
    // the others — 256 does not divide by 6.
    dice.push(JHANDI_SYMBOLS[unbiasedInt(stream, JHANDI_SYMBOLS.length)] as JhandiSymbol);
  }
  return { dice };
}

/** How many of the six dice show the chosen symbol. */
export function jhandiCount(result: JhandiThrow, symbol: JhandiSymbol): number {
  jhandiSymbolIndex(symbol);
  return result.dice.filter((face) => face === symbol).length;
}

export function jhandiPayout(
  stake: bigint,
  symbol: JhandiSymbol,
  result: JhandiThrow,
  rtp = JHANDI_MUNDA_RTP,
): bigint {
  const count = jhandiCount(result, symbol);
  if (count === 0) return 0n;
  return (stake * BigInt(Math.round(jhandiMultiplier(count, rtp) * 100))) / 100n;
}

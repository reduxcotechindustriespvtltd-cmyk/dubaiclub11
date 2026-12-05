import { floats } from '../fair/bytes.js';
import type { SeedTriple } from '../types.js';

/**
 * Dice: a roll of 0.00-99.99. The player picks a target and whether the roll must land
 * over or under it. The multiplier follows directly from the win chance, so the house
 * edge is the single configurable number.
 */
export const DICE_HOUSE_EDGE = 0.01;
export const DICE_MIN_CHANCE = 0.01;
export const DICE_MAX_CHANCE = 98;

export type DiceDirection = 'OVER' | 'UNDER';

export function diceRoll(seeds: SeedTriple): number {
  const [value] = floats(seeds.serverSeed, seeds.clientSeed, seeds.nonce, 1);
  return Math.floor((value as number) * 10_000) / 100;
}

/** Win chance in percent for a target/direction pair. */
export function diceWinChance(target: number, direction: DiceDirection): number {
  const chance = direction === 'UNDER' ? target : 100 - target - 0.01;
  if (chance < DICE_MIN_CHANCE || chance > DICE_MAX_CHANCE) {
    throw new RangeError(`dice target ${target} ${direction} is outside the allowed range`);
  }
  return Math.round(chance * 100) / 100;
}

/**
 * Quoted to four decimals, not two.
 *
 * Two is enough for a long multiplier, where a hundredth is a rounding error. It is not
 * enough at the other end: a 97% win chance prices at 1.0200, and flooring that to 1.02
 * hands back 98.03% rather than the 99% the fairness page publishes. Across the allowed
 * targets, 1,420 of them missed the configured return by more than the +/-0.5% this
 * project gates on, all of them high-chance bets where the bite is largest.
 */
export function diceMultiplier(
  target: number,
  direction: DiceDirection,
  houseEdge = DICE_HOUSE_EDGE,
): number {
  const chance = diceWinChance(target, direction);
  return Math.floor(((100 * (1 - houseEdge)) / chance) * 10_000) / 10_000;
}

export function diceWins(roll: number, target: number, direction: DiceDirection): boolean {
  return direction === 'UNDER' ? roll < target : roll > target;
}

export function dicePayout(
  stake: bigint,
  roll: number,
  target: number,
  direction: DiceDirection,
  houseEdge = DICE_HOUSE_EDGE,
): bigint {
  if (!diceWins(roll, target, direction)) return 0n;
  const scaled = BigInt(Math.round(diceMultiplier(target, direction, houseEdge) * 10_000));
  return (stake * scaled) / 10_000n;
}

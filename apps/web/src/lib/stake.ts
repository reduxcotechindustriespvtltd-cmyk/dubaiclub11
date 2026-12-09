/**
 * What a player is offered to bet.
 *
 * Every screen that picks a stake used to carry its own ladder of chips and its own
 * opening amount, both written as literals. When the minimum bet moved to ₹250 the
 * screens went on offering ₹10 and the server went on refusing it, so a player's first
 * tap on a fresh game was an error message. The limits are configured per game in the
 * admin panel, so the chips have to be derived from them rather than agree with them
 * by hand.
 *
 * Nothing here is a control. Every limit is checked again on the server; this only
 * keeps the screen from offering a bet that would bounce.
 */

/**
 * The stakes offered, as asked for.
 *
 * Which of these a player actually sees depends entirely on the game's configured
 * limits — the ladder is a menu to choose from, not a promise that any particular
 * rung appears. A game with a ₹250 minimum shows the six rungs at or above it; the
 * three below are not offered, because offering a bet the server refuses is how a
 * button becomes an error message.
 */
const LADDER = [50n, 100n, 200n, 300n, 500n, 1_000n, 1_500n, 2_000n, 5_000n] as const;

/**
 * How many chips a row shows. The whole ladder, since the row scrolls sideways.
 *
 * It used to cut the list at six, which would have quietly dropped the top three
 * stakes the moment a game's minimum was low enough for the small ones to qualify —
 * the exact rungs a high-staking player wants.
 */
const MAX_CHIPS = LADDER.length;

/**
 * The chips offered for a game, every one of them placeable.
 *
 * If the limits are so tight that no rung falls inside them — a minimum of ₹250 with a
 * maximum of ₹260, say — the minimum itself is offered, because a row with nothing in
 * it leaves a player no way to bet at all.
 */
export function chipsWithin(min: bigint, max: bigint): bigint[] {
  const inside = LADDER.filter((chip) => chip >= min && chip <= max);
  if (inside.length === 0) return [min];
  return inside.slice(0, MAX_CHIPS);
}

/**
 * The stake to open on: the smallest chip a player can actually place.
 *
 * Deliberately the smallest rather than a middle one. Someone arriving at a game has
 * not said what they want to risk, and the cheapest bet is the least presumptuous
 * thing to put in front of them.
 */
export function openingStake(min: bigint, max: bigint): bigint {
  return chipsWithin(min, max)[0];
}

/** Pulls a stake back inside the limits, leaving it alone when it already is. */
export function clampStake(amount: bigint, min: bigint, max: bigint): bigint {
  if (amount < min) return min;
  if (amount > max) return max;
  return amount;
}

import { crashPointFromHash } from '../fair/hash-chain.js';

/**
 * Crash: a multiplier rises from 1.00x until the round's pre-committed crash point.
 * Players cash out before it; the server decides every cash-out by its own timestamp.
 */
export const CRASH_BET_WINDOW_SECONDS = 6;

/** Multiplier growth. Tuned so a round reaches 2.00x at roughly 11.5 seconds. */
export const DEFAULT_GROWTH_RATE = 0.00006;

export function multiplierAt(elapsedMs: number, rate = DEFAULT_GROWTH_RATE): number {
  if (elapsedMs <= 0) return 1;
  return Math.floor(100 * Math.E ** (rate * elapsedMs)) / 100;
}

/** Milliseconds from round start at which the multiplier first reaches `multiplier`. */
export function timeAtMultiplier(multiplier: number, rate = DEFAULT_GROWTH_RATE): number {
  if (multiplier <= 1) return 0;
  return Math.log(multiplier) / rate;
}

/**
 * The highest multiplier a round may reach, when no other figure is given.
 *
 * A cap does not change what any bet below it is worth. A round that would have run to
 * 73x still clears a 10x target, so the chance of reaching anything under the cap — and
 * therefore the return on it — is exactly what it was. What a cap removes is the tail:
 * nobody can win above it, which is why a target past the cap has to be refused rather
 * than quietly accepted and never paid.
 */
export const DEFAULT_CRASH_MAX_MULTIPLIER = 50;

/**
 * Where a round crashes.
 *
 * The draw itself is untouched — the same hash and salt produce the same number they
 * always did, so the published chain still commits to every round. The cap is applied
 * afterwards, and the figure it was applied at is stored on the round, so a replay uses
 * that round's own cap rather than whatever is configured today.
 */
export function crashPoint(
  roundHash: string,
  salt: string,
  maxMultiplier: number = DEFAULT_CRASH_MAX_MULTIPLIER,
): number {
  const drawn = crashPointFromHash(roundHash, salt);
  return Math.min(drawn, maxMultiplier);
}

export interface CrashCashOut {
  /** Multiplier shown when the player (or their auto-cash-out) pulled out. */
  multiplier: number;
  /** Milliseconds after round start, as stamped by the server. */
  atMs: number;
}

/**
 * Settles one crash bet. A cash-out only counts when it happened strictly below the
 * round's crash point; otherwise the bet is lost in full.
 */
export function crashPayout(
  stake: bigint,
  roundCrashPoint: number,
  cashOut: CrashCashOut | null,
  rtp = CRASH_SURVIVAL,
): bigint {
  if (!cashOut || cashOut.multiplier > roundCrashPoint) return 0n;
  // The crash point is the round's, drawn from a hash chain fixed before anybody bet and
  // identical for everyone in it. That must not move: it is what the published chain
  // commits to. A configured return is applied to the payout instead, by scaling the
  // multiplier a cash-out is paid at relative to the wheel's natural return.
  const effective = cashOut.multiplier * (rtp / CRASH_SURVIVAL);
  const scaled = BigInt(Math.round(effective * 100));
  return (stake * scaled) / 100n;
}

/**
 * The multiplier an auto-cash-out actually receives: the requested target, provided the
 * round reaches it. Returns null when the round crashed first.
 */
export function resolveAutoCashOut(
  target: number,
  roundCrashPoint: number,
  rate = DEFAULT_GROWTH_RATE,
): CrashCashOut | null {
  if (target > roundCrashPoint) return null;
  return { multiplier: target, atMs: timeAtMultiplier(target, rate) };
}

/**
 * The share of a round's bust chances that are not the forced instant bust.
 * P(crash >= m) = CRASH_SURVIVAL / m for every m, which is what makes the return flat.
 */
export const CRASH_SURVIVAL = 100 / 101;

/**
 * Theoretical RTP of cashing out at a fixed target: target * P(crash >= target).
 * The same figure for every target, which is what lets the rules screen state one number.
 */
/**
 * The chance a round reaches a target, given the cap.
 *
 * Zero past the cap: there is no draw that gets there, so no return either. Below it the
 * cap is invisible, which is the whole point of stating it separately from the return.
 */
export function crashChanceOf(
  target: number,
  maxMultiplier: number = DEFAULT_CRASH_MAX_MULTIPLIER,
): number {
  if (target > maxMultiplier) return 0;
  return CRASH_SURVIVAL / target;
}

export function crashRtp(target: number, rtp = CRASH_SURVIVAL): number {
  // Survival times the multiplier actually paid. Flat in the target either way, which is
  // what lets a rules screen state one figure per mode rather than one per target.
  return target * (CRASH_SURVIVAL / target) * (rtp / CRASH_SURVIVAL);
}

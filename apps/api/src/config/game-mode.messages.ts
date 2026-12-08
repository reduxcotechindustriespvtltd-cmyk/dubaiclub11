/**
 * Every word the difficulty feature puts on screen.
 *
 * One file, so changing a sentence is one edit in one place rather than a hunt through
 * components. Each of these is the default: setting the matching environment variable
 * overrides it without a code change or a frontend rebuild.
 *
 * Placeholders in braces are filled from the live configuration at render time:
 *
 *   {mode}        NORMAL or HARD, as the badge spells it
 *   {game}        the game's name
 *   {rtp}         the return for the current mode, as a percentage
 *   {winChance}   the chance this particular bet wins, as a percentage
 *   {multiplier}  what this particular bet pays on a win
 *   {betsLeft}    bets remaining before hard mode
 *   {trigger}     how many bets it takes
 *
 * Two of these are load-bearing and validated at startup: the counter must keep
 * {betsLeft}, and the info line must keep {winChance}, {multiplier} and {rtp}. They are
 * how a player knows what they are betting into, so a rewrite may change the sentence
 * around them but not remove them.
 */
export const MESSAGES = {
  /** Progress toward the switch. Must contain {betsLeft}. */
  counter: '{betsLeft} / {trigger} bets until Hard Mode',

  /** The per-bet facts, beside the badge. Must contain {winChance}, {multiplier}, {rtp}. */
  infoLine: '{winChance}% chance · pays {multiplier}× · {rtp}% return',

  popupTitle: 'Hard Mode unlocked',
  popupBody:
    'From now on wins come less often and pay more. The return is {rtp}% and your top ' +
    'multiplier rises to {multiplier}×. The badge on every game shows which mode you are in.',
  popupButton: 'Got it',

  warningTitle: 'Hard Mode is close',
  warningBody:
    '{betsLeft} more bet and you move to Hard Mode: harder to win, bigger payouts, and a ' +
    '{rtp}% return. Every game screen will show the new badge.',

  fairnessHeading: 'Difficulty & Hard Mode',
  fairnessBody:
    'Every player starts in Normal mode. After {trigger} settled bets you move to Hard ' +
    'Mode automatically, in every game. Hard Mode makes wins rarer and larger, and pays ' +
    'a lower return. Nothing about this depends on whether you are winning or losing, on ' +
    'your balance, or on anything else about you — it is the bet count and nothing more, ' +
    'and it is the same for everybody. The badge on each game screen always shows which ' +
    'mode you are in, and the line beside it shows the exact chance, payout and return ' +
    'for the bet you are about to place. Results are still decided by the published ' +
    'algorithm from your own seeds, and every bet records the mode and return it was ' +
    'settled at, so you can recheck any of them on the verification page.',
} as const;

export type MessageKey = keyof typeof MESSAGES;

/**
 * Fills {placeholders} from a bag of values.
 *
 * A token with no value is left exactly as written rather than blanked. A sentence that
 * reads "{rtp}% return" is visibly unfinished and gets reported; one that reads "% return"
 * looks deliberate and does not.
 */
export function fillPlaceholders(
  template: string,
  values: Record<string, string | number | null | undefined>,
): string {
  return template.replace(/\{(\w+)\}/g, (whole, key: string) => {
    const value = values[key];
    return value === undefined || value === null ? whole : String(value);
  });
}

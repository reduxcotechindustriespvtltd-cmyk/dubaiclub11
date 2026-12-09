/**
 * What makes a username acceptable, said in words rather than as a regex.
 *
 * The server has the same rule and is the one that enforces it. The point of having
 * it here too is the wording: the server can only answer "Username may only contain
 * letters, numbers and underscores" after the form has been sent, and somebody who
 * typed a space has to work out for themselves that a space is a character. Naming
 * the exact problem as they type is the difference between a rule they can follow and
 * a form that keeps saying no.
 */

export const USERNAME_MIN = 3;
export const USERNAME_MAX = 20;

/** Mirrors the server's rule. Letters, digits and underscores, nothing else. */
const ALLOWED = /^[a-zA-Z0-9_]+$/;

export const USERNAME_HINT = `${USERNAME_MIN}–${USERNAME_MAX} characters. Letters, numbers and _ only — no spaces.`;

/**
 * What is wrong with a username, or null when nothing is.
 *
 * Space is called out on its own because it is far and away the commonest mistake and
 * the one people least expect to be a mistake — a name with a space in it looks
 * perfectly ordinary.
 */
export function usernameProblem(username: string): string | null {
  if (username.length === 0) return null;
  if (/\s/.test(username)) return 'No spaces in a username — try an underscore instead';
  if (username.length < USERNAME_MIN) {
    return `A username needs at least ${USERNAME_MIN} characters`;
  }
  if (username.length > USERNAME_MAX) {
    return `A username can be at most ${USERNAME_MAX} characters`;
  }
  if (!ALLOWED.test(username)) {
    const offending = [...new Set(username.replace(/[a-zA-Z0-9_]/g, '').split(''))].join(' ');
    return `Letters, numbers and _ only — remove ${offending}`;
  }
  return null;
}

/** The same check for a form that is about to be sent, where empty is also wrong. */
export function usernameProblemOnSubmit(username: string): string | null {
  if (username.trim().length === 0) return 'Choose a username';
  return usernameProblem(username);
}

/**
 * Whether an admin account has a second factor at all.
 *
 * Two kinds count. An authenticator app, confirmed during enrolment, is the one to
 * prefer: its codes change every thirty seconds and each is accepted once. A static
 * code is the fallback for where an app is impractical — it never changes, which
 * makes it a second password rather than a second factor, and it is bounded by the
 * sign-in lockout rather than by its own strength.
 *
 * The question "does this account have a second factor" is asked in two places that
 * must never disagree: the sign-in, deciding whether to send somebody to enrolment,
 * and the guard, refusing every request from an account that never finished. Asked
 * twice and answered differently, an account could sign in and then be refused by
 * every route — so it is asked once, here.
 */
export function hasSecondFactor(admin: {
  totpConfirmedAt: Date | null;
  staticCodeHash: string | null;
}): boolean {
  return admin.totpConfirmedAt !== null || admin.staticCodeHash !== null;
}

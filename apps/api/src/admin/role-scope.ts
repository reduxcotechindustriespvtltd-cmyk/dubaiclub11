import { RequestMethod } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { AdminRole } from '@prisma/client';

/**
 * Roles that are a job rather than a rank.
 *
 * The four original roles are a ladder — an owner can do everything an operator can,
 * an operator everything support can — and one number compared against another is
 * enough to enforce that. A desk role is not shaped like that at all. Somebody who
 * reviews deposits needs to approve a payment, which is an operator's power, while
 * having no business anywhere near payout percentages or the game catalogue, which an
 * operator takes for granted. There is no rung on the ladder that describes it.
 *
 * So this is the second half of the check: an explicit list of the routes a scoped
 * role may reach, matched against the route's own decorators rather than against the
 * URL that happened to arrive. Everything absent from the list is refused, which is
 * the direction that fails safely — a route added tomorrow is closed to a cashier
 * until somebody writes it down here and says why.
 *
 * A role not named in this file is unscoped and governed by rank alone, exactly as
 * before.
 */

/**
 * What a deposit desk needs, and the reason each line is on the list.
 *
 * Read it as the job: take the payments people claim to have made, decide which are
 * real, look up the player when something seems off, and shut an account that is
 * taking the mickey.
 *
 * Note what is deliberately absent. `POST admin/users/:id/Rupees` adjusts a balance by
 * hand and is the one route that would let this account quietly hand itself money
 * through a player it controls — a cashier approves payments that already happened,
 * and invents none. The team page, the payout percentages, the economy settings and
 * the game catalogue are absent for the same reason: none of them are this job.
 */
const CASHIER_ROUTES = [
  // Signing in, staying signed in, and setting up the second factor that signing in
  // requires. Without these the account cannot be used at all.
  'GET admin/auth/me',
  'POST admin/auth/totp/begin',
  'POST admin/auth/totp/confirm',

  // Ending their own sessions, if they think somebody else has them. Nobody else's.
  //
  // Changing their own password is deliberately absent. The account is issued to a
  // desk rather than owned by a person, and a password only an owner can set is a
  // password an owner can still hand to whoever is on shift tomorrow. If it needs
  // changing — somebody left, or it got out — an owner resets it from the team page.
  'POST admin/me/revoke-sessions',

  // The review queue itself, which is the job.
  'GET admin/deposits',
  'GET admin/deposits/counts',
  'POST admin/deposits/:id/approve',
  'POST admin/deposits/:id/decline',
  'POST admin/deposits/review',

  // Players, read-only, so a claim can be checked against the account that made it.
  'GET admin/users',
  'GET admin/users/:id',
  'GET admin/users/:id/ledger',

  // Blocking, because somebody at the desk is the first to see an account misbehaving
  // and should not have to find an owner to stop it. Audited to them either way.
  'PATCH admin/users/:id/block',

  // The leads screen the blocks are usually made from.
  'GET admin/alerts',
] as const;

const SCOPES: Partial<Record<AdminRole, ReadonlySet<string>>> = {
  [AdminRole.CASHIER]: new Set<string>(CASHIER_ROUTES),
};

const METHOD_NAMES: Record<number, string> = {
  [RequestMethod.GET]: 'GET',
  [RequestMethod.POST]: 'POST',
  [RequestMethod.PUT]: 'PUT',
  [RequestMethod.DELETE]: 'DELETE',
  [RequestMethod.PATCH]: 'PATCH',
  [RequestMethod.OPTIONS]: 'OPTIONS',
  [RequestMethod.HEAD]: 'HEAD',
  [RequestMethod.ALL]: 'ALL',
};

/** Joins the controller's prefix to the handler's path, without doubling the slashes. */
function join(prefix: string, path: string): string {
  const parts = [prefix, path]
    .map((part) => part.replace(/^\/+|\/+$/g, ''))
    .filter((part) => part.length > 0);
  return parts.join('/');
}

/**
 * The route as its decorators declare it — `PATCH admin/users/:id/block`, not the URL
 * that arrived.
 *
 * Reading the declaration rather than `request.path` is what makes the list above
 * worth trusting. A concrete URL has a real id in it, a query string, maybe a trailing
 * slash or a stray `%2e`, and matching those by hand is how an allow-list grows a hole.
 * The pattern is one fixed string per route, so the comparison is exact.
 */
export function routeKey(controller: object, handler: object): string {
  const method = Reflect.getMetadata(METHOD_METADATA, handler) as number | undefined;
  const prefix = (Reflect.getMetadata(PATH_METADATA, controller) as string | undefined) ?? '';
  const path = (Reflect.getMetadata(PATH_METADATA, handler) as string | undefined) ?? '';
  return `${METHOD_NAMES[method ?? RequestMethod.ALL] ?? 'ALL'} ${join(prefix, path)}`;
}

/** True when the role is a job rather than a rung, and so has a list to check. */
export function isScoped(role: AdminRole): boolean {
  return SCOPES[role] !== undefined;
}

/** Whether a scoped role may reach a route. Unscoped roles are governed by rank. */
export function mayReach(role: AdminRole, route: string): boolean {
  const allowed = SCOPES[role];
  return allowed === undefined || allowed.has(route);
}

/** Every route a scoped role may reach, for the test that keeps this list honest. */
export function scopeOf(role: AdminRole): ReadonlySet<string> | undefined {
  return SCOPES[role];
}

import { AdminRole } from '@prisma/client';
import { AdminController, AdminAuthController } from './admin.controller';
import { AdminDepositsController } from '../deposits/deposits.controller';
import { mayReach, routeKey, scopeOf } from './role-scope';

/**
 * The cashier scope is an allow-list of route patterns written by hand, and a list of
 * strings has no idea when the code moves underneath it. Two ways that goes wrong:
 *
 *  - A route is renamed. Its entry stops matching anything, the cashier silently
 *    loses a part of their job, and nobody finds out until somebody at the desk says
 *    a button stopped working.
 *  - A route is added under a path that looks allowed. The list is matched exactly so
 *    this cannot happen by accident, and the test below says so out loud.
 *
 * Both are caught here by checking the list against the controllers themselves.
 */

/** Every route a controller class declares, as the guard would key it. */
function routesOf(controller: new (...args: never[]) => object): string[] {
  const proto = controller.prototype as object;
  return Object.getOwnPropertyNames(proto)
    .filter((name) => name !== 'constructor')
    .map((name) => routeKey(controller, Object.getOwnPropertyDescriptor(proto, name)!.value))
    .filter((key) => !key.startsWith('ALL '));
}

const ADMIN_ROUTES = [
  ...routesOf(AdminController),
  ...routesOf(AdminAuthController),
  ...routesOf(AdminDepositsController),
];

describe('routeKey', () => {
  it('keys a route by its decorators, not by any URL', () => {
    expect(ADMIN_ROUTES).toContain('PATCH admin/users/:id/block');
    expect(ADMIN_ROUTES).toContain('GET admin/alerts');
    expect(ADMIN_ROUTES).toContain('POST admin/deposits/:id/approve');
    // `@Get()` with no argument is the collection itself, not a route called "/".
    expect(ADMIN_ROUTES).toContain('GET admin/deposits');
  });
});

describe('the cashier scope', () => {
  const scope = scopeOf(AdminRole.CASHIER)!;

  it('names only routes that exist', () => {
    const missing = [...scope].filter((route) => !ADMIN_ROUTES.includes(route));
    // A route here has been renamed or removed: either fix the entry or drop it.
    expect(missing).toEqual([]);
  });

  it('covers the job: reviewing deposits, reading players, blocking', () => {
    for (const route of [
      'GET admin/deposits',
      'GET admin/deposits/counts',
      'POST admin/deposits/:id/approve',
      'POST admin/deposits/:id/decline',
      'POST admin/deposits/review',
      'GET admin/users',
      'GET admin/users/:id',
      'GET admin/users/:id/ledger',
      'PATCH admin/users/:id/block',
      'GET admin/alerts',
    ]) {
      expect(mayReach(AdminRole.CASHIER, route)).toBe(true);
    }
  });

  it('refuses to let a cashier change its own password', () => {
    // The account belongs to a desk, not a person: an owner issues it and an owner
    // resets it. A password the desk can change is a password an owner can lose.
    expect(ADMIN_ROUTES).toContain('POST admin/me/password');
    expect(mayReach(AdminRole.CASHIER, 'POST admin/me/password')).toBe(false);
    // Ending their own sessions is still theirs to do.
    expect(mayReach(AdminRole.CASHIER, 'POST admin/me/revoke-sessions')).toBe(true);
  });

  it('refuses to let a cashier put Rupees into an account by hand', () => {
    // The one route that would turn this desk job into a way to pay yourself.
    expect(ADMIN_ROUTES).toContain('POST admin/users/:id/Rupees');
    expect(mayReach(AdminRole.CASHIER, 'POST admin/users/:id/Rupees')).toBe(false);
  });

  it('refuses everything else the panel can do', () => {
    const refused = ADMIN_ROUTES.filter((route) => !mayReach(AdminRole.CASHIER, route));
    // Far more is refused than allowed; that is the shape a desk role should have.
    expect(refused.length).toBeGreaterThan(scope.size);
    for (const route of [
      'GET admin/dashboard',
      'POST admin/economy',
      'POST admin/config',
      'GET admin/rounds/colour',
      'POST admin/content/banners',
    ]) {
      expect(mayReach(AdminRole.CASHIER, route)).toBe(false);
    }
  });

  it('leaves the ladder roles alone', () => {
    for (const role of [AdminRole.OWNER, AdminRole.OPERATOR, AdminRole.SUPPORT] as const) {
      expect(mayReach(role, 'POST admin/economy')).toBe(true);
    }
  });
});

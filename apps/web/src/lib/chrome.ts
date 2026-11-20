/**
 * Screens that bring their own header and stand on their own: no site bar above them, no
 * tabs below. Kept in one place because three components have to agree on the list.
 */
const BARE_ROUTES = ['/login', '/register', '/notifications', '/wheel'];

export function isBareRoute(pathname: string): boolean {
  return BARE_ROUTES.includes(pathname);
}

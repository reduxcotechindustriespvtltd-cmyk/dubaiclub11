/**
 * Two kinds of screen take their own chrome.
 *
 * A bare screen stands completely alone — no site bar, no tabs, no footer. A screen with
 * its own header replaces the site bar with a gradient of its own but keeps the tabs,
 * because it is one of the places the tabs lead to.
 */
const BARE_ROUTES = ['/login', '/register', '/notifications', '/wheel'];

const OWN_HEADER_ROUTES = ['/wallet', '/profile', '/promotion', '/missions'];

export function isBareRoute(pathname: string): boolean {
  return BARE_ROUTES.includes(pathname);
}

/** True when the site's own top bar should step aside for the screen's. */
export function hidesSiteHeader(pathname: string): boolean {
  return isBareRoute(pathname) || OWN_HEADER_ROUTES.includes(pathname);
}

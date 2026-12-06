/**
 * Two kinds of screen take their own chrome.
 *
 * A bare screen stands completely alone — no site bar, no tabs, no footer. A screen with
 * its own header replaces the site bar with a gradient of its own but keeps the tabs,
 * because it is one of the places the tabs lead to.
 */
const BARE_ROUTES = ['/login', '/register', '/notifications', '/wheel'];

const OWN_HEADER_ROUTES = [
  '/wallet',
  '/wallet/deposit',
  '/wallet/upi',
  '/wallet/withdraw',
  '/profile',
  '/promotion',
  '/missions',
];

/**
 * Screens that end in an action bar of their own. The tab bar would sit directly under
 * it — two bars stacked at the bottom of a phone, with the tabs the less useful of the
 * two. The screen's own header keeps the way back.
 */
const OWN_ACTION_BAR_ROUTES = ['/wallet/deposit', '/wallet/upi', '/wallet/withdraw'];

export function isBareRoute(pathname: string): boolean {
  return BARE_ROUTES.includes(pathname);
}

/** True when the site's own top bar should step aside for the screen's. */
export function hidesSiteHeader(pathname: string): boolean {
  return isBareRoute(pathname) || OWN_HEADER_ROUTES.includes(pathname);
}

/** True when a screen pins an action bar of its own to the bottom of the viewport. */
export function hasOwnActionBar(pathname: string): boolean {
  return OWN_ACTION_BAR_ROUTES.includes(pathname);
}

/** True when the tab bar should stay out of a screen's way. */
export function hidesBottomNav(pathname: string): boolean {
  return isBareRoute(pathname) || OWN_ACTION_BAR_ROUTES.includes(pathname);
}

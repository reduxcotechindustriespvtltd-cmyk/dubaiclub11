/**
 * What search engines and link previews are told about this site.
 *
 * Kept in one place so a title, a sitemap entry and a card preview cannot drift apart,
 * and so every claim made about the product is written once where it can be checked.
 *
 * A word on the wording below: it describes what the site is and what it does, and
 * nothing more. It names no winnings, no daily figure and no outcome, because none of
 * those can be promised — the games pay about 96% over the long run, which means the
 * expected result of playing is a loss, and a page that implies otherwise is false
 * however well it ranks.
 */

/** The public origin, with no trailing slash. Set per environment at build time. */
export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL ?? 'https://152.53.207.140.nip.io'
).replace(/\/+$/, '');

export const SITE_NAME = 'Dubai Club 11';

export const SITE_TAGLINE = 'Colour prediction, crash and slot games';

export const SITE_DESCRIPTION =
  'Dubai Club 11 is an online gaming platform with colour prediction, crash, slots and ' +
  'card games. Every round is provably fair: the result is published before play and can ' +
  'be recomputed from your own seed. Deposits and withdrawals by UPI. 18+ only.';

/**
 * The searches this site should answer, in the words people use.
 *
 * `keywords` carries almost no ranking weight on Google and has not for years — what
 * actually ranks is the title, the heading, and real text on the page. The list is here
 * because it is the brief, and because the same phrases are used in the copy below where
 * they are true.
 */
export const SEARCH_TERMS = [
  'Dubai Club 11',
  'Dubai Club game',
  'colour prediction game',
  'colour prediction app',
  'online colour prediction',
  'crash game online',
  'andar bahar online',
  'dragon tiger online',
  'teen patti style card game',
  'jhandi munda online',
  'provably fair games',
  'UPI deposit game app',
  'online game app India',

  // The Hindi and Hinglish searches the brief asks this site to answer. Written the
  // way people type them, misspellings and all, because that is what gets typed.
  'paise wala game kaun sa hai',
  'real paise kamane wala game',
  'ghar baithe paise kamane wala game',
  '1 din mai 10000 kamane wala game',
  'paise milne wala game konsa hai',
  'sabse accha paise kamane wala game konsa hai',
  'highest paise kamane wala game',
  'earn money game',
  'mobile mai game khel kar paise kaise kamaye',
  'mobile mein paise kamane wala game',
  'no 1 game in india',
  'top ten earn money game',
  'highest earn money game',
  'sach mai paise kamane wala game',
  'real cash game app',
  'genuine game earn real money',
  'genuine game paise kamaane ke liye',
  'konsa game mai sabse zyada paise kamate hai log',
] as const;

/** Every public URL, for the sitemap. Routes behind a sign-in are deliberately absent. */
export const PUBLIC_ROUTES = [
  '/',
  '/games/colour/30s',
  '/games/colour/1m',
  '/games/colour/3m',
  '/games/colour/5m',
  '/games/crash',
  '/games/dice',
  '/games/mines',
  '/games/limbo',
  '/games/plinko',
  '/games/keno',
  '/games/tower',
  '/games/fortune',
  '/games/roulette',
  '/games/andar-bahar',
  '/games/dragon-tiger',
  '/games/lucky7',
  '/games/hilo',
  '/games/coinflip',
  '/games/jhandi-munda',
  '/games/desert-gold',
  '/games/fruit-blast',
  '/games/temple-riches',
  '/games/neon-777',
  '/leaderboard',
  '/promotion',
  '/wheel',
  '/help',
  '/help/fairness',
  '/help/terms',
  '/help/privacy',
  '/help/contact',
  '/verify',
  '/login',
  '/register',
] as const;

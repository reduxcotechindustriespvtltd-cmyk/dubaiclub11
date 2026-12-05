/** Values the website, admin panel and API must agree on. */

/**
 * The notice the platform rules require, word for word.
 *
 * One constant, surfaced in the footer, the signup screen, the wallet and the Terms, so
 * the four of them can never drift apart or be edited in three places out of four.
 */
export const COIN_NOTICE =
  '';

export const MINIMUM_AGE = 18;

/** Default economy. The admin panel may change these; it may not add new coin sources. */
export const DEFAULT_ECONOMY = {
  signupBonus: 29n,
  dailyReward: 2n,
  faucetAmount: 1n,
  /** The faucet only tops up a player who is nearly out of Rupees. */
  faucetBalanceThreshold: 5n,
  faucetIntervalMinutes: 60,
  referralReward: 5n,
  referredSignupBonus: 3n,
  minBet: 1n,
  maxBet: 100n,
  /**
   * Whether withdrawal requests are being accepted, 1 or 0. Closing them tells players
   * exactly that; it never disguises itself as a failure on their side.
   */
  withdrawalsOpen: 1,
  /** The payout window quoted to a player, in hours, once a request is recorded. */
  withdrawalEtaMinHours: 4,
  withdrawalEtaMaxHours: 6,
} as const;

export const LEDGER_TYPES = [
  'SIGNUP_BONUS',
  'DAILY_BONUS',
  'FAUCET',
  'MISSION',
  'REFERRAL',
  'BET',
  'WIN',
  'REFUND',
  'ADMIN_ADJUST',
] as const;

export type LedgerType = (typeof LEDGER_TYPES)[number];

/** The only ways Rupees may ever enter a player's balance. */
export const COIN_SOURCES: readonly LedgerType[] = [
  'SIGNUP_BONUS',
  'DAILY_BONUS',
  'FAUCET',
  'MISSION',
  'REFERRAL',
  'WIN',
  'REFUND',
  'ADMIN_ADJUST',
] as const;

export const COLOUR_MODE_SLUGS = ['30s', '1m', '3m', '5m'] as const;
export type ColourModeSlug = (typeof COLOUR_MODE_SLUGS)[number];

/** Maps the API's enum spelling to the slug used in URLs and game-math. */
export const COLOUR_MODE_ENUM = {
  '30s': 'M30S',
  '1m': 'M1',
  '3m': 'M3',
  '5m': 'M5',
} as const;

export const SOCKET_EVENTS = {
  roundOpen: 'round:open',
  roundLock: 'round:lock',
  roundResult: 'round:result',
  balance: 'wallet:balance',
  crashBetting: 'crash:betting',
  crashStart: 'crash:start',
  crashTick: 'crash:tick',
  crashEnd: 'crash:end',
} as const;

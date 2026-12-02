/** Values the website, admin panel and API must agree on. */

/**
 * The notice the platform rules require, word for word.
 *
 * One constant, surfaced in the footer, the signup screen, the wallet and the Terms, so
 * the four of them can never drift apart or be edited in three places out of four.
 */
export const COIN_NOTICE =
  'Coins may have monetary value and may be purchased, transferred, redeemed or withdrawn only where supported by the platform and permitted under applicable laws, licensing requirements and platform policies.';

export const MINIMUM_AGE = 18;

/** Default economy. The admin panel may change these; it may not add new coin sources. */
export const DEFAULT_ECONOMY = {
  signupBonus: 1_000n,
  dailyReward: 200n,
  faucetAmount: 50n,
  /** The faucet only tops up a player who is nearly out of coins. */
  faucetBalanceThreshold: 100n,
  faucetIntervalMinutes: 60,
  referralReward: 500n,
  referredSignupBonus: 250n,
  minBet: 10n,
  maxBet: 10_000n,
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

/** The only ways coins may ever enter a player's balance. */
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

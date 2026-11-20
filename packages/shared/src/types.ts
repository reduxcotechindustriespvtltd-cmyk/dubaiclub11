import type { ColourModeSlug, LedgerType } from './constants.js';

export interface PublicUser {
  id: string;
  username: string;
  displayName: string | null;
  avatarUrl: string | null;
  balance: string;
  referralCode: string;
  createdAt: string;
}

export interface LedgerEntryView {
  id: string;
  type: LedgerType;
  amount: string;
  balanceAfter: string;
  ref: string | null;
  reason: string | null;
  createdAt: string;
}

export interface RoundView {
  period: string;
  mode: ColourModeSlug;
  startsAt: string;
  locksAt: string;
  endsAt: string;
  seedHash: string;
  seed: string | null;
  result: number | null;
  status: 'OPEN' | 'LOCKED' | 'SETTLED';
}

export interface WalletSummary {
  balance: string;
  dailyRewardAvailableAt: string | null;
  faucetAvailableAt: string | null;
  faucetBlockedByBalance: boolean;
  /** The economy as it stands right now, so a screen never states a stale amount. */
  rewards: {
    daily: string;
    faucet: string;
    faucetBelowBalance: string;
    referral: string;
    referredSignup: string;
  };
}

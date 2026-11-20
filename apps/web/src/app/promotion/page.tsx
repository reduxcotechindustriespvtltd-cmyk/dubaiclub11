'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ChevronRight, Copy, HelpCircle, UserRoundPlus } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { play } from '@/lib/feedback';
import { formatCoins } from '@/lib/format';
import { useAuthSheet } from '@/components/auth-sheet';

interface Rewards {
  signup: string;
  daily: string;
  faucet: string;
  faucetBelowBalance: string;
  referral: string;
  referredSignup: string;
}

interface Referrals {
  referralCode: string;
  totalReferred: number;
  coinsEarned: string;
  referrals: Array<{ username: string; joinedAt: string }>;
}

/**
 * How referrals actually work here, numbered the way the reference lays them out.
 *
 * The scheme this design came from pays commission on what a recruit deposits, through
 * six levels of downline. There are no deposits here and no second level, so these rules
 * describe what this platform really does — stating otherwise would be a promise the
 * ledger cannot keep.
 */
const RULES = [
  'Referrals are one level deep. Friends you invite are yours. Friends they invite are theirs — there is no downline beneath that, and nobody earns a commission on anyone else’s play.',
  'Share your invite code, or the link that carries it. Your friend enters it when they create their account.',
  'Both of you are paid in coins the moment their account is created. There is nothing to claim afterwards and nothing to wait for.',
  'Coins only. There are no deposits on this platform, so there is nothing to take a percentage of, and coins cannot be bought, withdrawn or exchanged for money or prizes.',
  'One person, one account. Accounts that share a device or a network are flagged for a human to review, and referral coins from accounts made to game this are reversed.',
];

export default function PromotionPage() {
  const { player } = useAuth();
  const { openLogin } = useAuthSheet();
  const [referrals, setReferrals] = useState<Referrals | null>(null);
  const [rewards, setRewards] = useState<Rewards | null>(null);
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    setReferrals(await api<Referrals>('/referrals').catch(() => null));
  }, []);

  // What the programme pays is public, so a visitor can read it before signing up.
  useEffect(() => {
    void api<Rewards>('/content/rewards')
      .then(setRewards)
      .catch(() => setRewards(null));
  }, []);

  useEffect(() => {
    if (player) void load();
    // Keyed on the player's id, not the player object: the object is replaced whenever
    // the balance changes, and depending on it would reload on every coin that moves.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [player?.id, load]);

  return (
    <div>
      <div className="flex items-center justify-between bg-surface-raised px-4 py-3">
        <span className="w-9" aria-hidden />
        <h1 className="text-lg font-bold">Promotion</h1>
        <Link href="/help" aria-label="Help" className="grid h-9 w-9 place-items-center text-brand">
          <HelpCircle className="h-6 w-6" />
        </Link>
      </div>

      <div
        className="px-4 pb-10 pt-4"
        style={{
          backgroundImage:
            'linear-gradient(100deg, rgb(var(--brand-from)), rgb(var(--brand-to)))',
        }}
      >
        <div className="rounded-xl bg-surface-raised p-6 text-center">
          <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-brand-soft text-brand">
            <UserRoundPlus className="h-8 w-8" />
          </span>
          <h2 className="mt-3 text-xl font-extrabold">Invite friends</h2>

          {player && referrals ? (
            <>
              <p className="mt-1.5 text-sm text-ink-muted">
                Your invite code, who has joined, and the coins it has paid you.
              </p>

              <code className="mt-4 block rounded-lg bg-surface-sunken px-3 py-3.5 font-mono text-xl tracking-[0.2em]">
                {referrals.referralCode}
              </code>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard?.writeText(referrals.referralCode);
                  setCopied(true);
                  play('tap');
                  setTimeout(() => setCopied(false), 1500);
                }}
                className="btn-primary mt-3 w-full py-3.5"
              >
                <Copy className="h-5 w-5" />
                {copied ? 'Copied' : 'Copy invite code'}
              </button>

              <div className="mt-4 grid grid-cols-2 gap-3 text-left">
                <div className="rounded-lg bg-surface-sunken p-3">
                  <p className="label-muted">Friends joined</p>
                  <p className="text-xl font-extrabold tabular">{referrals.totalReferred}</p>
                </div>
                <div className="rounded-lg bg-surface-sunken p-3">
                  <p className="label-muted">Coins earned</p>
                  <p className="text-xl font-extrabold tabular text-brand">
                    {formatCoins(referrals.coinsEarned)}
                  </p>
                </div>
              </div>
            </>
          ) : (
            <>
              <p className="mt-1.5 text-sm text-ink-muted">
                Log in to see your invite code, who has joined and what it has paid you
              </p>
              <button
                type="button"
                onClick={() => openLogin('/promotion', 'the invite programme', 'area')}
                className="btn-primary mt-5 w-full py-3.5"
              >
                Log in to view
                <ChevronRight className="h-5 w-5" />
              </button>
            </>
          )}
        </div>
      </div>

      <div className="px-4 pt-6 text-center">
        <h2 className="text-xl font-extrabold text-brand">
          【Invite a friend】<span className="text-ink"> programme</span>
        </h2>
        <p className="mt-1 text-sm font-semibold text-ink-muted">
          This programme runs all the time
        </p>
      </div>

      <ol className="space-y-4 px-4 pt-5">
        {RULES.map((rule, index) => (
          <li key={rule} className="overflow-hidden rounded-xl bg-surface-raised">
            <div className="flex justify-center">
              {/* The numbered tab, cut away at the bottom corners as the design has it. */}
              <span
                className="px-10 pb-2 pt-1.5 text-sm font-bold text-white"
                style={{
                  backgroundImage:
                    'linear-gradient(100deg, rgb(var(--brand-from)), rgb(var(--brand-to)))',
                  clipPath: 'polygon(0 0, 100% 0, 88% 100%, 12% 100%)',
                }}
              >
                {String(index + 1).padStart(2, '0')}
              </span>
            </div>
            <p className="px-5 pb-5 pt-3 text-[15px] leading-relaxed text-ink-muted">{rule}</p>
          </li>
        ))}
      </ol>

      <section className="px-4 pt-6">
        <div className="overflow-hidden rounded-xl bg-surface-raised">
          <div
            className="grid grid-cols-[1fr_auto] gap-3 px-4 py-3.5 text-sm font-bold text-white"
            style={{
              backgroundImage:
                'linear-gradient(100deg, rgb(var(--brand-from)), rgb(var(--brand-to)))',
            }}
          >
            <span>Who</span>
            <span className="text-right">Coins paid, once</span>
          </div>

          {[
            { who: 'You, for each friend who joins', coins: rewards?.referral },
            { who: 'Your friend, on top of their signup bonus', coins: rewards?.referredSignup },
          ].map((row) => (
            <div
              key={row.who}
              className="grid grid-cols-[1fr_auto] items-center gap-3 border-b border-line px-4 py-3.5 text-sm last:border-0"
            >
              <span className="min-w-0 text-ink-muted">{row.who}</span>
              <span className="text-right text-lg font-extrabold tabular text-brand">
                {row.coins ? formatCoins(row.coins) : '—'}
              </span>
            </div>
          ))}
        </div>
        <p className="mt-2 text-center text-xs text-ink-muted">
          Coins only. These figures are the economy as it stands today.
        </p>
      </section>

      {player && referrals && referrals.referrals.length > 0 ? (
        <section className="px-4 pt-6">
          <h3 className="mb-3 text-[17px] font-extrabold">Friends you invited</h3>
          <ul className="overflow-hidden rounded-xl bg-surface-raised">
            {referrals.referrals.map((friend) => (
              <li
                key={friend.username}
                className="flex items-center justify-between gap-3 border-b border-line px-4 py-3 text-sm last:border-0"
              >
                <span className="min-w-0 truncate font-semibold">{friend.username}</span>
                <span className="shrink-0 text-ink-muted">
                  {new Date(friend.joinedAt).toLocaleDateString()}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Copy, Dices, Gift, Grid3x3, ShieldCheck, Target, Trophy, Users } from 'lucide-react';
import type { WalletSummary } from '@gamezone/shared';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { play } from '@/lib/feedback';
import { formatCoins, formatWait } from '@/lib/format';
import { useAuthSheet } from '@/components/auth-sheet';

interface Mission {
  slug: string;
  title: string;
  description: string;
  cadence: 'DAILY' | 'WEEKLY' | 'ONE_OFF';
  rewardCoins: string;
  target: number;
  progress: number;
  complete: boolean;
  claimed: boolean;
}

interface Referrals {
  referralCode: string;
  totalReferred: number;
  coinsEarned: string;
  referrals: Array<{ username: string; joinedAt: string }>;
}

/** Picked from what the mission actually asks for, so the list is scannable. */
function missionIcon(mission: Mission) {
  const text = `${mission.slug} ${mission.title}`.toLowerCase();
  if (/seed|verif|fair|working/.test(text)) return <ShieldCheck className="h-6 w-6" />;
  if (/win|coin/.test(text)) return <Trophy className="h-6 w-6" />;
  if (/game|different|try/.test(text)) return <Grid3x3 className="h-6 w-6" />;
  if (/round|bet|play/.test(text)) return <Dices className="h-6 w-6" />;
  return <Target className="h-6 w-6" />;
}

const CADENCE: Record<Mission['cadence'], string> = {
  DAILY: 'Today',
  WEEKLY: 'This week',
  ONE_OFF: 'One off',
};

export default function ActivityPage() {
  const { player, setBalance } = useAuth();
  const { openLogin } = useAuthSheet();
  const [missions, setMissions] = useState<Mission[]>([]);
  const [referrals, setReferrals] = useState<Referrals | null>(null);
  const [wallet, setWallet] = useState<WalletSummary | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [list, referral, summary] = await Promise.all([
      api<Mission[]>('/missions').catch(() => []),
      api<Referrals>('/referrals').catch(() => null),
      api<WalletSummary>('/wallet').catch(() => null),
    ]);
    setMissions(list);
    setReferrals(referral);
    setWallet(summary);
  }, []);

  useEffect(() => {
    if (player) void load();
    // Keyed on the player's id, not the player object: the object is replaced whenever
    // the balance changes, and depending on it would reload on every coin that moves.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [player?.id, load]);

  async function claim(slug: string) {
    setMessage(null);
    try {
      const result = await api<{ reward: string; balance: string }>(`/missions/${slug}/claim`, {
        method: 'POST',
      });
      setBalance(result.balance);
      play('win');
      setMessage(`+${formatCoins(result.reward)} coins`);
      await load();
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : 'Could not claim that');
    }
  }

  return (
    <div>
      <header
        className="px-4 pb-6 pt-3 text-center text-white"
        style={{
          backgroundImage:
            'linear-gradient(100deg, rgb(var(--brand-from)), rgb(var(--brand-to)))',
        }}
      >
        <h1 className="text-xl font-extrabold tracking-tight">Activity</h1>

        {player ? (
          <p className="mt-1.5 text-sm text-white/90">
            Everything here pays coins. Nothing here costs anything.
          </p>
        ) : (
          <button
            type="button"
            onClick={() => openLogin('/missions', 'your missions', 'area')}
            className="mx-auto mt-4 block w-full max-w-[16rem] rounded-full bg-white py-3 text-lg font-bold text-brand"
          >
            Login
          </button>
        )}
      </header>

      <Shortcuts />

      <div className="grid grid-cols-2 gap-3 px-4 pt-4">
        <InfoCard
          tone="from-[#fde4de] to-[#fdd0c6]"
          icon={<Gift className="h-10 w-10 text-brand" />}
          title="Daily reward"
          body={
            wallet
              ? `${formatCoins(wallet.rewards.daily)} coins once a day, free.`
              : 'Free coins once a day, every day.'
          }
          footer={
            wallet?.dailyRewardAvailableAt
              ? `Ready in ${formatWait(new Date(wallet.dailyRewardAvailableAt).getTime() - Date.now())}`
              : 'Ready to claim'
          }
          href="/wallet"
        />
        <InfoCard
          tone="from-[#e6f3ff] to-[#d4e8ff]"
          icon={<Trophy className="h-10 w-10 text-[#3b82f6]" />}
          title="Top-up faucet"
          body={
            wallet
              ? `${formatCoins(wallet.rewards.faucet)} coins when you drop below ${formatCoins(
                  wallet.rewards.faucetBelowBalance,
                )}.`
              : 'A top-up when you are nearly out of coins.'
          }
          footer="Hourly"
          href="/wallet"
        />
      </div>

      <section className="px-4 pt-5">
        <h2 className="mb-3 flex items-center gap-2 text-[17px] font-extrabold">
          <Target className="h-6 w-6 text-brand" />
          Missions
        </h2>

        {!player ? (
          <p className="rounded-xl bg-surface-raised p-4 text-sm text-ink-muted">
            Log in to see your missions and what each one pays.
          </p>
        ) : missions.length === 0 ? (
          <p className="rounded-xl bg-surface-raised p-4 text-sm text-ink-muted">
            No missions are running at the moment.
          </p>
        ) : (
          <ul className="space-y-3">
            {missions.map((mission) => (
              <MissionCard key={mission.slug} mission={mission} onClaim={() => claim(mission.slug)} />
            ))}
          </ul>
        )}

        {message ? (
          <p className="mt-3 text-center text-sm font-bold text-brand">{message}</p>
        ) : null}
      </section>

      {player && referrals ? <ReferralCard referrals={referrals} wallet={wallet} /> : null}
    </div>
  );
}

/** The three ways in, as icon tiles. Each one goes somewhere that actually exists. */
function Shortcuts() {
  const items = [
    { href: '/wallet', label: 'Daily\nreward', icon: <Gift className="h-8 w-8" />, tone: 'from-[#34d399] to-[#10b981]' },
    { href: '/leaderboard', label: 'Leader\nboard', icon: <Trophy className="h-8 w-8" />, tone: 'from-[#a78bfa] to-[#7c3aed]' },
    { href: '/missions#referrals', label: 'Invite\nfriends', icon: <Users className="h-8 w-8" />, tone: 'from-[#a78bfa] to-[#7c3aed]' },
  ];

  return (
    <div className="flex justify-around bg-surface px-4 pt-4">
      {items.map((item) => (
        <Link key={item.label} href={item.href} className="flex w-24 flex-col items-center gap-2">
          <span
            className={`grid h-16 w-16 place-items-center rounded-2xl bg-gradient-to-br ${item.tone} text-white shadow-[0_4px_10px_rgba(16,24,40,0.12)]`}
          >
            {item.icon}
          </span>
          <span className="whitespace-pre-line text-center text-[13px] font-semibold leading-tight text-ink">
            {item.label}
          </span>
        </Link>
      ))}
    </div>
  );
}

function InfoCard({
  tone,
  icon,
  title,
  body,
  footer,
  href,
}: {
  tone: string;
  icon: React.ReactNode;
  title: string;
  body: string;
  footer: string;
  href: string;
}) {
  return (
    <Link href={href} className="overflow-hidden rounded-xl bg-surface-raised">
      <span className={`grid h-24 place-items-center bg-gradient-to-br ${tone}`}>{icon}</span>
      <span className="block p-3.5">
        <span className="block text-[15px] font-extrabold">{title}</span>
        <span className="mt-1 block text-[13px] leading-snug text-ink-muted">{body}</span>
        <span className="mt-2 block text-[11px] font-bold uppercase tracking-wide text-brand">
          {footer}
        </span>
      </span>
    </Link>
  );
}

function MissionCard({ mission, onClaim }: { mission: Mission; onClaim: () => void }) {
  const percent = Math.min(100, (mission.progress / mission.target) * 100);
  const claimable = mission.complete && !mission.claimed;

  return (
    <li className="overflow-hidden rounded-xl bg-surface-raised">
      <div className="flex items-start gap-3 p-4">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand">
          {missionIcon(mission)}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3">
            <h3 className="text-[15px] font-extrabold leading-tight">{mission.title}</h3>
            <span className="shrink-0 rounded-full bg-brand-soft px-2.5 py-1 text-xs font-bold text-brand">
              +{formatCoins(mission.rewardCoins)}
            </span>
          </div>
          <p className="mt-0.5 text-[13px] leading-snug text-ink-muted">{mission.description}</p>
          <p className="mt-1 text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
            {CADENCE[mission.cadence]}
          </p>
        </div>
      </div>

      <div className="px-4 pb-4">
        <div className="h-2 overflow-hidden rounded-full bg-surface-sunken">
          <div className="h-full rounded-full bg-brand transition-all" style={{ width: `${percent}%` }} />
        </div>
        <div className="mt-2.5 flex items-center justify-between">
          <span className="text-xs tabular text-ink-muted">
            {mission.progress} / {mission.target}
          </span>
          <button
            type="button"
            disabled={!claimable}
            onClick={onClaim}
            className={`px-5 py-2 text-sm ${claimable ? 'btn-primary' : 'btn-secondary opacity-60'}`}
          >
            {mission.claimed ? 'Claimed' : 'Claim'}
          </button>
        </div>
      </div>
    </li>
  );
}

function ReferralCard({
  referrals,
  wallet,
}: {
  referrals: Referrals;
  wallet: WalletSummary | null;
}) {
  const [copied, setCopied] = useState(false);

  return (
    <section id="referrals" className="px-4 pt-5">
      <h2 className="mb-3 flex items-center gap-2 text-[17px] font-extrabold">
        <Users className="h-6 w-6 text-brand" />
        Invite a friend
      </h2>

      <div className="overflow-hidden rounded-xl bg-surface-raised">
        <div
          className="p-5 text-white"
          style={{
            backgroundImage: 'linear-gradient(110deg, rgb(var(--brand-from)), #f7b267)',
          }}
        >
          <p className="text-lg font-extrabold">
            {wallet
              ? `${formatCoins(wallet.rewards.referral)} coins per friend`
              : 'Coins for every friend who joins'}
          </p>
          <p className="mt-1 text-sm text-white/90">
            They get a bonus too. Coins only — nothing here converts to money.
          </p>
        </div>

        <div className="p-4">
          <p className="label-muted">Your invite code</p>
          <div className="mt-1.5 flex items-center gap-2">
            <code className="flex-1 rounded-lg bg-surface-sunken px-3.5 py-3 font-mono text-lg tracking-widest">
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
              aria-label="Copy invite code"
              className="btn-secondary h-12 w-12 shrink-0 p-0"
            >
              <Copy className="h-5 w-5" />
            </button>
          </div>
          {copied ? <p className="mt-2 text-xs font-bold text-brand">Copied</p> : null}

          <div className="mt-4 grid grid-cols-2 gap-3">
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
        </div>
      </div>
    </section>
  );
}

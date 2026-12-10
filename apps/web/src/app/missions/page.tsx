'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Copy, Dices, Gift, Grid3x3, ShieldCheck, Target, Trophy, Users } from 'lucide-react';
import type { WalletSummary } from '@gamezone/shared';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { play } from '@/lib/feedback';
import { formatRupees, formatWait } from '@/lib/format';
import { useAuthSheet } from '@/components/auth-sheet';
import { Donut, GradientHeader, IconTile } from '@/components/gradient-header';

interface Mission {
  slug: string;
  title: string;
  description: string;
  cadence: 'DAILY' | 'WEEKLY' | 'ONE_OFF';
  rewardRupees: string;
  target: number;
  progress: number;
  complete: boolean;
  claimed: boolean;
}

interface Referrals {
  referralCode: string;
  totalReferred: number;
  RupeesEarned: string;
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
      setMessage(`+${formatRupees(result.reward)}`);
      await load();
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : 'Could not claim that');
    }
  }

  const claimed = missions.filter((mission) => mission.claimed).length;
  const ready = missions.filter((mission) => mission.complete && !mission.claimed);
  const waiting = ready.reduce((total, mission) => total + Number(mission.rewardRupees), 0);
  // Everything still unclaimed, whether or not it is finished: what the board is worth
  // to this player if they work through it.
  const onOffer = missions
    .filter((mission) => !mission.claimed)
    .reduce((total, mission) => total + Number(mission.rewardRupees), 0);
  const percent = missions.length > 0 ? (claimed / missions.length) * 100 : 0;

  return (
    <div className="min-h-dvh">
      <GradientHeader title="Activity" showBack={false}>
        {player ? (
          <div className="pt-4 text-center">
            <Target className="mx-auto h-9 w-9 opacity-90" />
            <p className="mt-2 text-4xl font-extrabold tabular">
              {claimed}
              <span className="text-2xl font-bold text-white/70">/{missions.length}</span>
            </p>
            <p className="text-sm text-white/85">Missions completed</p>

            <div className="mt-5 grid grid-cols-2 divide-x divide-white/25">
              <div>
                <p className="text-xl font-bold tabular">{formatRupees(String(waiting))}</p>
                <p className="text-[13px] text-white/80">Waiting to claim</p>
              </div>
              <div>
                <p className="text-xl font-bold tabular">{referrals?.totalReferred ?? 0}</p>
                <p className="text-[13px] text-white/80">Friends invited</p>
              </div>
            </div>
          </div>
        ) : (
          <div className="pt-5 text-center">
            <p className="text-sm text-white/90">
              Everything here pays Rupees. Nothing here costs anything.
            </p>
            <button
              type="button"
              onClick={() => openLogin('/missions', 'your missions', 'area')}
              className="mx-auto mt-4 block w-full max-w-[16rem] rounded-full bg-white py-3 text-lg font-bold text-brand"
            >
              Login
            </button>
          </div>
        )}
      </GradientHeader>

      {player ? (
        <section className="card mx-4 mt-4 p-5">
          <div className="flex items-center justify-around gap-4">
            <Donut
              percent={percent}
              colour="rgb(var(--brand))"
              value={formatRupees(String(onOffer))}
              label="Rupees still on offer"
            />
            <div className="min-w-0 flex-1 space-y-1.5 text-[13px] text-ink-muted">
              <p>
                <span className="font-bold text-ink">{ready.length}</span> ready to claim right now.
              </p>
              <p>
                <span className="font-bold text-ink">
                  {missions.length - claimed - ready.length}
                </span>{' '}
                still in progress.
              </p>
              <p className="text-[11px] leading-snug">
                Missions reset on their own schedule — daily ones come back tomorrow.
              </p>
            </div>
          </div>
        </section>
      ) : null}

      <Shortcuts />

      <div className="grid grid-cols-2 gap-3 px-4 pt-4">
        <InfoCard
          tone="from-[#ede9fe] to-[#ddd6fe]"
          icon={<Gift className="h-10 w-10 text-brand" />}
          // Titled "Deposit Money" until now, which is what it is not: the body says
          // "once a day, free" and the button claims a reward. The name came from a
          // rename that ran through a word it should have left alone, and it sent
          // anybody looking to add money to the one card that does not.
          title="Daily reward"
          body={
            wallet
              ? `${formatRupees(wallet.rewards.daily)} once a day, free.`
              : 'Free Rupees once a day, every day.'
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
              ? `${formatRupees(wallet.rewards.faucet)} when you drop below ${formatRupees(
                  wallet.rewards.faucetBelowBalance,
                )}.`
              : 'A top-up when you are nearly out of Rupees.'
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
          <p className="card p-4 text-sm text-ink-muted">
            Log in to see your missions and what each one pays.
          </p>
        ) : missions.length === 0 ? (
          <p className="card p-4 text-sm text-ink-muted">No missions are running at the moment.</p>
        ) : (
          <ul className="space-y-3">
            {missions.map((mission) => (
              <MissionCard
                key={mission.slug}
                mission={mission}
                onClaim={() => claim(mission.slug)}
              />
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

/** The four ways in, on the same tiles the wallet uses. Each goes somewhere real. */
function Shortcuts() {
  return (
    <div className="flex justify-around px-4 pt-5">
      <IconTile
        href="/wallet"
        icon={<Gift className="h-7 w-7" />}
        label={'Daily\nreward'}
        tone="from-[#34d399] to-[#059669]"
      />
      <IconTile
        href="/leaderboard"
        icon={<Trophy className="h-7 w-7" />}
        label={'Leader\nboard'}
        tone="from-[#fbbf24] to-[#d97706]"
      />
      <IconTile
        href="/wheel"
        icon={<Dices className="h-7 w-7" />}
        label={'Invite\nwheel'}
        tone="from-[#60a5fa] to-[#2563eb]"
      />
      <IconTile
        href="#referrals"
        icon={<Users className="h-7 w-7" />}
        label={'Invite\nfriends'}
        tone="from-[#c084fc] to-[#9333ea]"
      />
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
    <Link href={href} className="overflow-hidden card">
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
    <li className="overflow-hidden card">
      <div className="flex items-start gap-3 p-4">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand">
          {missionIcon(mission)}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3">
            <h3 className="text-[15px] font-extrabold leading-tight">{mission.title}</h3>
            <span className="shrink-0 rounded-full bg-brand-soft px-2.5 py-1 text-xs font-bold text-brand">
              +{formatRupees(mission.rewardRupees)}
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
          <div
            className="h-full rounded-full bg-brand transition-all"
            style={{ width: `${percent}%` }}
          />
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

      <div className="overflow-hidden card">
        <div
          className="p-5 text-white"
          style={{
            backgroundImage: 'linear-gradient(160deg, #a855f7 0%, #9333ea 45%, #6b21a8 100%)',
          }}
        >
          <p className="text-lg font-extrabold">
            {wallet
              ? `${formatRupees(wallet.rewards.referral)} per friend`
              : 'Rupees for every friend who joins'}
          </p>
          <p className="mt-1 text-sm text-white/90">
            They get a bonus too. Rupees only — nothing here converts to money.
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
              <p className="label-muted">Rupees earned</p>
              <p className="text-xl font-extrabold tabular text-brand">
                {formatRupees(referrals.RupeesEarned)}
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

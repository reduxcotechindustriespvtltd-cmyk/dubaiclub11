'use client';

import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { formatCoins } from '@/lib/format';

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

const CADENCE: Record<Mission['cadence'], string> = {
  DAILY: 'Today',
  WEEKLY: 'This week',
  ONE_OFF: 'One off',
};

export default function MissionsPage() {
  const { player, setBalance } = useAuth();
  const [missions, setMissions] = useState<Mission[]>([]);
  const [referrals, setReferrals] = useState<Referrals | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [list, referral] = await Promise.all([
      api<Mission[]>('/missions'),
      api<Referrals>('/referrals'),
    ]);
    setMissions(list);
    setReferrals(referral);
  }, []);

  useEffect(() => {
    if (player) void load();
  }, [player, load]);

  async function claim(slug: string) {
    setMessage(null);
    try {
      const result = await api<{ reward: string; balance: string }>(`/missions/${slug}/claim`, {
        method: 'POST',
      });
      setBalance(result.balance);
      setMessage(`+${formatCoins(result.reward)} coins`);
      await load();
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : 'Could not claim that');
    }
  }

  if (!player) {
    return <p className="px-4 py-6 text-sm text-ink-muted">Sign in to see your missions.</p>;
  }

  return (
    <div className="space-y-5 px-4 py-4">
      <h1 className="text-xl font-bold">Missions</h1>
      {message ? <p className="text-center text-sm">{message}</p> : null}

      <ul className="space-y-3">
        {missions.map((mission) => (
          <li key={mission.slug} className="card p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] uppercase tracking-wide text-ink-muted">
                  {CADENCE[mission.cadence]}
                </p>
                <p className="font-semibold">{mission.title}</p>
                <p className="text-sm text-ink-muted">{mission.description}</p>
              </div>
              <span className="shrink-0 rounded-full bg-surface-sunken px-2.5 py-1 text-xs font-semibold">
                +{formatCoins(mission.rewardCoins)}
              </span>
            </div>

            <div className="mt-3 h-2 overflow-hidden rounded-full bg-surface-sunken">
              <div
                className="h-full rounded-full bg-gradient-to-r from-game-violet to-[#6d4bf6] transition-all"
                style={{ width: `${Math.min(100, (mission.progress / mission.target) * 100)}%` }}
              />
            </div>
            <div className="mt-2 flex items-center justify-between">
              <span className="text-xs tabular text-ink-muted">
                {mission.progress} / {mission.target}
              </span>
              <button
                type="button"
                disabled={!mission.complete || mission.claimed}
                onClick={() => claim(mission.slug)}
                className={`px-4 py-1.5 text-sm ${
                  mission.complete && !mission.claimed
                    ? 'btn-primary'
                    : 'btn-secondary text-ink-muted'
                }`}
              >
                {mission.claimed ? 'Claimed' : 'Claim'}
              </button>
            </div>
          </li>
        ))}
      </ul>

      {referrals ? (
        <section className="card p-4">
          <h2 className="font-semibold">Invite a friend</h2>
          <p className="mt-1 text-sm text-ink-muted">
            You both get coins when they sign up with your code. Coins only — there is nothing to
            cash out.
          </p>
          <p className="mt-3 rounded-lg bg-surface-sunken px-3 py-2 text-center font-mono text-lg tracking-widest">
            {referrals.referralCode}
          </p>
          <div className="mt-3 flex justify-between text-sm">
            <span className="text-ink-muted">Friends joined</span>
            <span className="font-semibold tabular">{referrals.totalReferred}</span>
          </div>
          <div className="flex justify-between text-sm">
            <span className="text-ink-muted">Coins earned</span>
            <span className="font-semibold tabular">{formatCoins(referrals.coinsEarned)}</span>
          </div>
        </section>
      ) : null}
    </div>
  );
}

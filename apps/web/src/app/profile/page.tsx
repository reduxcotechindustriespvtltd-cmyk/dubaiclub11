'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { formatCoins } from '@/lib/format';
import { Field } from '@/components/field';

interface Stats {
  betsPlaced: number;
  coinsStaked: string;
  coinsWon: string;
}

interface HistoryRow {
  id: string;
  game: string;
  reference: string;
  detail: string;
  amount: string;
  payout: string;
  status: string;
  createdAt: string;
}

export default function ProfilePage() {
  const router = useRouter();
  const { player, signOut } = useAuth();
  const [stats, setStats] = useState<Stats | null>(null);
  const [history, setHistory] = useState<HistoryRow[]>([]);
  const [displayName, setDisplayName] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [s, h] = await Promise.all([
      api<Stats>('/me/stats'),
      api<HistoryRow[]>('/me/history?take=30'),
    ]);
    setStats(s);
    setHistory(h);
  }, []);

  useEffect(() => {
    if (player) {
      setDisplayName(player.displayName ?? '');
      void load();
    }
  }, [player, load]);

  async function saveProfile() {
    setMessage(null);
    try {
      await api('/me', { method: 'PATCH', body: JSON.stringify({ displayName }) });
      setMessage('Saved');
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : 'Could not save');
    }
  }

  async function changePassword() {
    setMessage(null);
    try {
      await api('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setMessage('Password changed — other devices have been signed out');
      setCurrentPassword('');
      setNewPassword('');
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : 'Could not change your password');
    }
  }

  if (!player) {
    return (
      <div className="px-4 py-6 text-center">
        <Link
          href="/login"
          className="inline-block rounded-full bg-game-violet px-6 py-2.5 font-semibold text-white"
        >
          Sign in
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-5 px-4 py-4">
      <header>
        <h1 className="text-xl font-bold">{player.displayName ?? player.username}</h1>
        <p className="text-sm text-ink-muted">@{player.username}</p>
      </header>

      {stats ? (
        <section className="grid grid-cols-3 gap-3 text-center">
          <div className="rounded-xl bg-surface-raised p-3">
            <p className="text-xs text-ink-muted">Bets</p>
            <p className="text-lg font-semibold tabular">{stats.betsPlaced}</p>
          </div>
          <div className="rounded-xl bg-surface-raised p-3">
            <p className="text-xs text-ink-muted">Staked</p>
            <p className="text-lg font-semibold tabular">{formatCoins(stats.coinsStaked)}</p>
          </div>
          <div className="rounded-xl bg-surface-raised p-3">
            <p className="text-xs text-ink-muted">Won</p>
            <p className="text-lg font-semibold tabular text-game-green">
              {formatCoins(stats.coinsWon)}
            </p>
          </div>
        </section>
      ) : null}

      <nav className="grid grid-cols-2 gap-3">
        <Link href="/profile/seeds" className="rounded-xl bg-surface-raised p-4 text-sm font-semibold">
          Seeds and fairness
        </Link>
        <Link href="/wallet" className="rounded-xl bg-surface-raised p-4 text-sm font-semibold">
          Coin history
        </Link>
      </nav>

      <section className="space-y-3 rounded-xl bg-surface-raised p-4">
        <h2 className="font-semibold">Display name</h2>
        <Field label="Shown on leaderboards" value={displayName} onChange={setDisplayName} />
        <button
          type="button"
          onClick={saveProfile}
          className="w-full rounded-full bg-game-violet py-2.5 text-sm font-semibold text-white"
        >
          Save
        </button>
      </section>

      <section className="space-y-3 rounded-xl bg-surface-raised p-4">
        <h2 className="font-semibold">Change password</h2>
        <Field
          label="Current password"
          value={currentPassword}
          onChange={setCurrentPassword}
          type="password"
          autoComplete="current-password"
        />
        <Field
          label="New password"
          value={newPassword}
          onChange={setNewPassword}
          type="password"
          autoComplete="new-password"
        />
        <button
          type="button"
          onClick={changePassword}
          className="w-full rounded-full bg-game-violet py-2.5 text-sm font-semibold text-white"
        >
          Change password
        </button>
      </section>

      {message ? <p className="text-center text-sm">{message}</p> : null}

      <section>
        <h2 className="mb-2 text-sm font-semibold text-ink-muted">Recent play</h2>
        <ul className="divide-y divide-line rounded-xl bg-surface-raised">
          {history.map((row) => (
            <li key={row.id} className="flex items-center justify-between gap-3 px-3 py-2.5 text-sm">
              <div className="min-w-0">
                <p className="font-medium capitalize">{row.game}</p>
                <p className="truncate text-[11px] text-ink-muted">
                  {row.detail} · {new Date(row.createdAt).toLocaleString()}
                </p>
              </div>
              <div className="shrink-0 text-right tabular">
                <p className="text-ink-muted">-{formatCoins(row.amount)}</p>
                <p className={Number(row.payout) > 0 ? 'font-semibold text-game-green' : 'text-ink-muted'}>
                  {Number(row.payout) > 0 ? `+${formatCoins(row.payout)}` : 'Lost'}
                </p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <button
        type="button"
        onClick={async () => {
          await signOut();
          router.push('/');
        }}
        className="w-full rounded-full bg-surface-raised py-3 text-sm font-semibold text-game-red"
      >
        Sign out
      </button>
    </div>
  );
}

'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ChevronRight, Gem, Shield, Sparkles, Trophy, Wallet } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { useAuthSheet } from '@/components/auth-sheet';
import { formatCoins } from '@/lib/format';
import { Field } from '@/components/field';
import { SoundToggle } from '@/components/sound-toggle';
import { ThemeToggle } from '@/components/theme-toggle';
import { SectionHeading } from '@/components/ui';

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

/**
 * Tiers are cosmetic and earned by playing. They carry no coins and no entitlement —
 * nothing here may imply a reward that the economy cannot actually pay.
 */
const TIERS = [
  { name: 'Rookie', at: 0 },
  { name: 'Challenger', at: 25 },
  { name: 'Pro', at: 100 },
  { name: 'Elite', at: 500 },
  { name: 'Legend', at: 2_000 },
] as const;

function tierFor(rounds: number) {
  const index = TIERS.reduce((best, tier, i) => (rounds >= tier.at ? i : best), 0);
  const current = TIERS[index] as (typeof TIERS)[number];
  const next = TIERS[index + 1];
  const span = next ? next.at - current.at : 1;
  return {
    name: current.name,
    next: next?.name ?? null,
    toGo: next ? next.at - rounds : 0,
    progress: next ? Math.min(100, ((rounds - current.at) / span) * 100) : 100,
  };
}

/** A stable colour pair per player, so an avatar is recognisably theirs. */
function avatarColours(seed: string): [string, string] {
  let hash = 0;
  for (const character of seed) hash = (hash * 31 + character.charCodeAt(0)) >>> 0;
  const hue = hash % 360;
  return [`hsl(${hue} 70% 52%)`, `hsl(${(hue + 48) % 360} 68% 38%)`];
}

export default function ProfilePage() {
  const router = useRouter();
  const { player, loading, signOut } = useAuth();
  const { openLogin } = useAuthSheet();
  const [stats, setStats] = useState<Stats | null>(null);
  const [history, setHistory] = useState<HistoryRow[]>([]);
  const [displayName, setDisplayName] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [s, h] = await Promise.all([
      api<Stats>('/me/stats').catch(() => null),
      api<HistoryRow[]>('/me/history?take=30').catch(() => []),
    ]);
    if (s) setStats(s);
    setHistory(h);
  }, []);

  useEffect(() => {
    if (player) {
      setDisplayName(player.displayName ?? '');
      void load();
    }
  }, [player, load]);

  // Arriving here signed out — by link, by typing it, or by coming back to a stale tab —
  // asks in the same sheet the Account tab uses.
  useEffect(() => {
    if (!loading && !player) openLogin('/profile', 'your account', 'area');
  }, [loading, player, openLogin]);

  // Derived from the play history rather than stored, so nothing can drift out of step.
  const highlights = useMemo(() => {
    let bestPayout = 0n;
    let bestMultiplier = 0;
    const played = new Map<string, number>();

    for (const row of history) {
      const payout = BigInt(row.payout);
      const amount = BigInt(row.amount);
      if (payout > bestPayout) bestPayout = payout;
      if (amount > 0n) {
        const multiplier = Number(payout) / Number(amount);
        if (multiplier > bestMultiplier) bestMultiplier = multiplier;
      }
      played.set(row.game, (played.get(row.game) ?? 0) + 1);
    }

    const favourite = [...played.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
    return { bestPayout, bestMultiplier, favourite };
  }, [history]);

  if (!player) {
    return (
      <div className="px-4 py-10 text-center">
        <p className="text-sm text-ink-muted">Your account lives behind a sign-in.</p>
        <button
          type="button"
          onClick={() => openLogin('/profile', 'your account', 'area')}
          className="btn-primary mt-4 px-6 py-3"
        >
          Log in
        </button>
      </div>
    );
  }

  const rounds = stats?.betsPlaced ?? 0;
  const tier = tierFor(rounds);
  const [from, to] = avatarColours(player.username);
  const initial = (player.displayName ?? player.username).slice(0, 1).toUpperCase();
  const joined = new Date(player.createdAt).toLocaleDateString(undefined, {
    month: 'long',
    year: 'numeric',
  });

  return (
    <div className="space-y-5 px-4 py-4">
      <section className="card overflow-hidden">
        <div className="flex items-center gap-3.5 p-4">
          <span
            aria-hidden
            className="grid h-16 w-16 shrink-0 place-items-center rounded-full text-2xl font-extrabold text-white ring-2 ring-white/15"
            style={{ backgroundImage: `linear-gradient(135deg, ${from}, ${to})` }}
          >
            {initial}
          </span>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-xl font-extrabold tracking-tight">
              {player.displayName ?? player.username}
            </h1>
            <p className="truncate text-sm text-ink-muted">@{player.username}</p>
            <p className="mt-1 flex items-center gap-1.5 text-[11px] text-ink-muted">
              <Sparkles className="h-3.5 w-3.5 text-game-gold" />
              {tier.name} · playing since {joined}
            </p>
          </div>
        </div>

        <div className="border-t border-line bg-surface-sunken px-4 py-3">
          <div className="mb-1.5 flex items-baseline justify-between text-xs">
            <span className="font-semibold">{tier.name}</span>
            <span className="text-ink-muted">
              {tier.next ? `${tier.toGo} rounds to ${tier.next}` : 'Top tier'}
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-line">
            <div
              className="h-full rounded-full bg-brand transition-all"
              style={{ width: `${tier.progress}%` }}
            />
          </div>
          <p className="mt-1.5 text-[11px] text-ink-muted">
            Tiers are for show — they pay no coins and unlock nothing to cash out.
          </p>
        </div>
      </section>

      <section className="grid grid-cols-2 gap-3">
        <StatTile icon={<Trophy className="h-4 w-4" />} label="Rounds played" value={rounds.toLocaleString()} />
        <StatTile
          icon={<Gem className="h-4 w-4" />}
          label="Best win"
          value={formatCoins(highlights.bestPayout)}
          tone="win"
        />
        <StatTile
          icon={<Wallet className="h-4 w-4" />}
          label="Coins staked"
          value={formatCoins(stats?.coinsStaked ?? '0')}
        />
        <StatTile
          icon={<Sparkles className="h-4 w-4" />}
          label="Coins won"
          value={formatCoins(stats?.coinsWon ?? '0')}
          tone="win"
        />
      </section>

      {highlights.favourite || highlights.bestMultiplier > 0 ? (
        <section className="card flex items-center justify-between gap-3 p-4 text-sm">
          {highlights.favourite ? (
            <div className="min-w-0">
              <p className="label-muted">Most played</p>
              <p className="truncate font-semibold capitalize">{highlights.favourite}</p>
            </div>
          ) : null}
          {highlights.bestMultiplier > 0 ? (
            <div className="shrink-0 text-right">
              <p className="label-muted">Best multiplier</p>
              <p className="font-bold tabular text-game-green">
                {highlights.bestMultiplier.toFixed(2)}×
              </p>
            </div>
          ) : null}
        </section>
      ) : null}

      <nav className="card divide-y divide-line">
        <Row href="/wallet" icon={<Wallet className="h-4 w-4" />} label="Coins and history" />
        <Row href="/missions" icon={<Trophy className="h-4 w-4" />} label="Missions and referrals" />
        <Row href="/profile/seeds" icon={<Shield className="h-4 w-4" />} label="Seeds and fairness" />
      </nav>

      <section className="card flex items-center justify-between p-4">
        <div>
          <h2 className="text-sm font-semibold">Appearance and sound</h2>
          <p className="text-[11px] text-ink-muted">Saved on this device.</p>
        </div>
        <div className="flex gap-2">
          <SoundToggle />
          <ThemeToggle />
        </div>
      </section>

      <section>
        <SectionHeading title="Recent play" />
        {history.length === 0 ? (
          <p className="card p-4 text-sm text-ink-muted">
            Nothing yet — every round you play shows up here.
          </p>
        ) : (
          <ul className="card divide-y divide-line">
            {history.map((row) => {
              const won = Number(row.payout) > 0;
              return (
                <li key={row.id} className="flex items-center justify-between gap-3 px-3.5 py-3 text-sm">
                  <div className="min-w-0">
                    <p className="font-semibold capitalize">{row.game}</p>
                    <p className="truncate text-[11px] text-ink-muted">
                      {row.detail} · {new Date(row.createdAt).toLocaleString()}
                    </p>
                  </div>
                  <div className="shrink-0 text-right tabular">
                    <p className="text-[11px] text-ink-muted">-{formatCoins(row.amount)}</p>
                    <p className={won ? 'font-bold text-game-green' : 'text-ink-muted'}>
                      {won ? `+${formatCoins(row.payout)}` : 'Lost'}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="card space-y-3 p-4">
        <h2 className="text-sm font-semibold">Display name</h2>
        <Field label="Shown on leaderboards" value={displayName} onChange={setDisplayName} />
        <button type="button" onClick={saveProfile} className="btn-primary w-full py-2.5">
          Save
        </button>
      </section>

      <section className="card space-y-3 p-4">
        <h2 className="text-sm font-semibold">Change password</h2>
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
        <button type="button" onClick={changePassword} className="btn-primary w-full py-2.5">
          Change password
        </button>
      </section>

      {message ? <p className="text-center text-sm font-semibold">{message}</p> : null}

      <button
        type="button"
        onClick={async () => {
          await signOut();
          router.push('/');
        }}
        className="btn-secondary w-full py-3 text-game-red"
      >
        Sign out
      </button>
    </div>
  );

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
}

function StatTile({
  icon,
  label,
  value,
  tone,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  tone?: 'win';
}) {
  return (
    <div className="card p-3.5">
      <p className="flex items-center gap-1.5 label-muted">
        <span className="text-ink-muted">{icon}</span>
        {label}
      </p>
      <p className={`mt-1 text-xl font-extrabold tabular ${tone === 'win' ? 'text-game-green' : ''}`}>
        {value}
      </p>
    </div>
  );
}

function Row({ href, icon, label }: { href: string; icon: React.ReactNode; label: string }) {
  return (
    <Link href={href} className="flex items-center gap-3 px-4 py-3.5 text-sm font-semibold">
      <span className="text-ink-muted">{icon}</span>
      <span className="flex-1">{label}</span>
      <ChevronRight className="h-4 w-4 text-ink-muted" />
    </Link>
  );
}

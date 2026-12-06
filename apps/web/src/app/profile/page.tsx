'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Bell,
  ChartNoAxesColumn,
  ChevronRight,
  Copy,
  Dices,
  Gift,
  Globe,
  History,
  Info,
  LogOut,
  MessageSquare,
  Megaphone,
  Settings,
  ShieldCheck,
  Sparkles,
  Target,
  Trophy,
  Wallet,
} from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { play } from '@/lib/feedback';
import { formatRupees } from '@/lib/format';
import { DEPOSIT_CASHBACK_PERCENT, MIN_WITHDRAW, WITHDRAW_LOCKED_MESSAGE } from '@/lib/upi';
import { useAuthSheet } from '@/components/auth-sheet';
import { Field } from '@/components/field';
import { GradientHeader, IconTile } from '@/components/gradient-header';
import { SoundToggle } from '@/components/sound-toggle';
import { ThemeToggle } from '@/components/theme-toggle';

interface Stats {
  betsPlaced: number;
  RupeesStaked: string;
  RupeesWon: string;
}

interface HistoryRow {
  id: string;
  game: string;
  detail: string;
  amount: string;
  payout: string;
  status: string;
  createdAt: string;
}

/**
 * Tiers are cosmetic and earned by playing. They carry no Rupees and no entitlement —
 * nothing here may imply a reward the economy cannot actually pay.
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
  return [`hsl(${hue} 70% 58%)`, `hsl(${(hue + 48) % 360} 68% 42%)`];
}

export default function AccountPage() {
  const router = useRouter();
  const { player, loading, signOut } = useAuth();
  const { openLogin } = useAuthSheet();
  const [stats, setStats] = useState<Stats | null>(null);
  const [history, setHistory] = useState<HistoryRow[]>([]);
  const [unread, setUnread] = useState(0);
  const [displayName, setDisplayName] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    const [s, h, n] = await Promise.all([
      api<Stats>('/me/stats').catch(() => null),
      api<HistoryRow[]>('/me/history?take=30').catch(() => []),
      api<{ count: number }>('/notifications/unread-count').catch(() => ({ count: 0 })),
    ]);
    if (s) setStats(s);
    setHistory(h);
    setUnread(n.count);
  }, []);

  useEffect(() => {
    if (player) {
      setDisplayName(player.displayName ?? '');
      void load();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [player?.id, load]);

  useEffect(() => {
    if (!loading && !player) openLogin('/profile', 'your account', 'area');
  }, [loading, player, openLogin]);

  // Derived from the play history rather than stored, so nothing can drift out of step.
  const best = useMemo(() => {
    let payout = 0n;
    let multiplier = 0;
    for (const row of history) {
      const paid = BigInt(row.payout);
      if (paid > payout) payout = paid;
      const amount = BigInt(row.amount);
      if (amount > 0n) multiplier = Math.max(multiplier, Number(paid) / Number(amount));
    }
    return { payout, multiplier };
  }, [history]);

  if (!player) {
    return (
      <div className="px-4 py-10 text-center">
        <p className="text-sm text-ink-muted">Your account lives behind a sign-in.</p>
      </div>
    );
  }

  const rounds = stats?.betsPlaced ?? 0;
  const tier = tierFor(rounds);
  const [from, to] = avatarColours(player.username);
  const initial = (player.displayName ?? player.username).slice(0, 1).toUpperCase();

  return (
    <div className="min-h-dvh">
      <GradientHeader title="Account" onBack={() => router.push('/')}>
        <div className="mt-3 flex items-center gap-3.5">
          <span
            aria-hidden
            className="grid h-16 w-16 shrink-0 place-items-center rounded-full text-2xl font-extrabold text-white ring-2 ring-white/40"
            style={{ backgroundImage: `linear-gradient(135deg, ${from}, ${to})` }}
          >
            {initial}
          </span>
          <div className="min-w-0">
            <p className="flex items-center gap-2 truncate text-xl font-extrabold">
              {player.displayName ?? player.username}
              <span className="rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide">
                {tier.name}
              </span>
            </p>
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard?.writeText(player.username);
                setCopied(true);
                play('tap');
                setTimeout(() => setCopied(false), 1500);
              }}
              className="mt-1 flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-semibold"
            >
              @{player.username}
              <Copy className="h-3 w-3" />
              {copied ? 'copied' : null}
            </button>
            <p className="mt-1 text-[11px] text-white/80">
              Playing since {new Date(player.createdAt).toLocaleDateString()}
            </p>
          </div>
        </div>
      </GradientHeader>

      <div className="space-y-4 px-4 pb-24">
        <section className="card -mt-4 p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="label-muted">Total Rupees</p>
              <p className="text-2xl font-extrabold tabular">{formatRupees(player.balance)}</p>
            </div>
            <Link href="/wallet" className="btn-secondary px-4 py-2.5 text-sm">
              Open wallet
            </Link>
          </div>

          {/* The two movements of money, given the weight they have on this screen: a
              player opens the account page to put Rupees in or take them out far more
              often than for anything else below. Both figures come from the constants
              the wallet screens price against, so the three cannot disagree. */}
          <div className="mt-4 grid grid-cols-2 gap-3">
            <MoneyAction
              href="/wallet/deposit"
              icon={<ArrowDownToLine className="h-7 w-7" />}
              label="Deposit"
              note={`${DEPOSIT_CASHBACK_PERCENT}% cashback`}
              tone="linear-gradient(118deg, #34d399, #059669)"
            />
            <MoneyAction
              href="/wallet/withdraw"
              icon={<ArrowUpFromLine className="h-7 w-7" />}
              label="Withdraw"
              note={
                Number(player.balance) < MIN_WITHDRAW
                  ? WITHDRAW_LOCKED_MESSAGE
                  : `Min ${formatRupees(String(MIN_WITHDRAW))}`
              }
              tone="linear-gradient(118deg, #60a5fa, #2563eb)"
            />
          </div>

          <div className="mt-4 flex justify-around border-t border-line pt-4">
            <IconTile
              icon={<Wallet className="h-7 w-7" />}
              label="Wallet"
              tone="from-[#c084fc] to-[#9333ea]"
              href="/wallet"
            />
            <IconTile
              icon={<Gift className="h-7 w-7" />}
              label={'Daily\nreward'}
              tone="from-[#34d399] to-[#059669]"
              href="/wallet"
            />
            <IconTile
              icon={<Target className="h-7 w-7" />}
              label="Missions"
              tone="from-[#fbbf24] to-[#d97706]"
              href="/missions"
            />
            <IconTile
              icon={<Sparkles className="h-7 w-7" />}
              label="Invite"
              tone="from-[#f472b6] to-[#db2777]"
              href="/promotion"
            />
          </div>

          <div className="mt-4 rounded-lg bg-surface-sunken p-3">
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
              Tiers are for show — they pay no Rupees and unlock nothing to cash out.
            </p>
          </div>
        </section>

        <section className="grid grid-cols-2 gap-3">
          <Card2
            icon={<Dices className="h-6 w-6 text-[#9333ea]" />}
            title="Game history"
            sub={`${rounds} rounds`}
            href="#play"
          />
          <Card2
            icon={<History className="h-6 w-6 text-[#059669]" />}
            title="Coin history"
            sub="Every movement"
            href="/wallet#history"
          />
          <Card2
            icon={<ShieldCheck className="h-6 w-6 text-[#2563eb]" />}
            title="Seeds"
            sub="Check any result"
            href="/profile/seeds"
          />
          <Card2
            icon={<Trophy className="h-6 w-6 text-[#d97706]" />}
            title="Leaderboard"
            sub="Where you rank"
            href="/leaderboard"
          />
        </section>

        <section className="grid grid-cols-2 gap-3">
          <Stat label="Rupees staked" value={formatRupees(stats?.RupeesStaked ?? '0')} />
          <Stat label="Rupees won" value={formatRupees(stats?.RupeesWon ?? '0')} tone />
          <Stat label="Best win" value={formatRupees(best.payout)} tone />
          <Stat
            label="Best multiplier"
            value={best.multiplier > 0 ? `${best.multiplier.toFixed(2)}×` : '—'}
            tone
          />
        </section>

        <nav className="card divide-y divide-line">
          <Row
            href="/notifications"
            icon={<Bell className="h-5 w-5 text-brand" />}
            label="Notifications"
            badge={unread}
          />
          <Row
            href="/missions"
            icon={<Gift className="h-5 w-5 text-brand" />}
            label="Missions and rewards"
          />
          <Row
            href="/leaderboard"
            icon={<ChartNoAxesColumn className="h-5 w-5 text-brand" />}
            label="Game statistics"
          />
          <Row
            href="/help"
            icon={<Globe className="h-5 w-5 text-brand" />}
            label="Language"
            value="English"
          />
        </nav>

        <section className="card p-4">
          <h2 className="mb-3 text-[15px] font-extrabold">Service centre</h2>
          <div className="grid grid-cols-3 gap-y-5">
            <Service icon={<Settings className="h-6 w-6" />} label="Settings" href="#settings" />
            <Service
              icon={<MessageSquare className="h-6 w-6" />}
              label="Feedback"
              href="/help/contact"
            />
            <Service
              icon={<Megaphone className="h-6 w-6" />}
              label="Announcements"
              href="/notifications"
            />
            <Service
              icon={<ShieldCheck className="h-6 w-6" />}
              label="Provably fair"
              href="/help/fairness"
            />
            <Service icon={<Info className="h-6 w-6" />} label="Help" href="/help" />
            <Service icon={<Info className="h-6 w-6" />} label="Terms" href="/help/terms" />
          </div>
        </section>

        <section id="play">
          <h2 className="mb-2 text-[17px] font-extrabold">Recent play</h2>
          {history.length === 0 ? (
            <p className="card p-4 text-sm text-ink-muted">
              Nothing yet — every round you play shows up here.
            </p>
          ) : (
            <ul className="card divide-y divide-line">
              {history.slice(0, 12).map((row) => {
                const won = Number(row.payout) > 0;
                return (
                  <li
                    key={row.id}
                    className="flex items-center justify-between gap-3 px-4 py-3 text-sm"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold capitalize">{row.game}</p>
                      <p className="truncate text-[11px] text-ink-muted">
                        {row.detail} · {new Date(row.createdAt).toLocaleString()}
                      </p>
                    </div>
                    <div className="shrink-0 text-right tabular">
                      <p className="text-[11px] text-ink-muted">-{formatRupees(row.amount)}</p>
                      <p className={won ? 'font-bold text-game-green' : 'text-ink-muted'}>
                        {won ? `+${formatRupees(row.payout)}` : 'Lost'}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section id="settings" className="card flex items-center justify-between p-4">
          <div>
            <h2 className="text-sm font-semibold">Appearance and sound</h2>
            <p className="text-[11px] text-ink-muted">Saved on this device.</p>
          </div>
          <div className="flex gap-2">
            <SoundToggle />
            <ThemeToggle />
          </div>
        </section>

        <section className="card space-y-3 p-4">
          <h2 className="text-sm font-semibold">Display name</h2>
          <Field label="Shown on leaderboards" value={displayName} onChange={setDisplayName} />
          <button type="button" onClick={saveProfile} className="btn-primary w-full py-2.5">
            Save
          </button>
        </section>

        {message ? <p className="text-center text-sm font-bold text-brand">{message}</p> : null}

        <button
          type="button"
          onClick={async () => {
            await signOut();
            router.push('/');
          }}
          className="btn-secondary w-full py-3.5 text-game-red"
        >
          <LogOut className="h-4 w-4" />
          Log out
        </button>
      </div>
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
}

/**
 * One of the two money actions at the top of the account page: a filled tile, sized to
 * be the first thing a thumb reaches. The note under the label carries the one fact
 * that decides whether the tap is worth making — the cashback on offer, or the figure
 * a withdrawal needs.
 */
function MoneyAction({
  href,
  icon,
  label,
  note,
  tone,
}: {
  href: string;
  icon: React.ReactNode;
  label: string;
  note: string;
  tone: string;
}) {
  return (
    <Link
      href={href}
      className="flex items-center gap-3 rounded-xl px-4 py-3.5 text-white transition-transform active:scale-[0.98]"
      style={{ backgroundImage: tone }}
    >
      <span className="shrink-0">{icon}</span>
      <span className="min-w-0">
        <span className="block text-[16px] font-extrabold leading-tight">{label}</span>
        <span className="block truncate text-[11px] leading-snug text-white/85">{note}</span>
      </span>
    </Link>
  );
}

function Card2({
  icon,
  title,
  sub,
  href,
}: {
  icon: React.ReactNode;
  title: string;
  sub: string;
  href: string;
}) {
  return (
    <Link href={href} className="card flex items-start gap-3 p-4">
      <span className="shrink-0">{icon}</span>
      <span className="min-w-0">
        <span className="block text-[15px] font-bold leading-tight">{title}</span>
        <span className="block text-[12px] text-ink-muted">{sub}</span>
      </span>
    </Link>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: boolean }) {
  return (
    <div className="card p-3.5">
      <p className="label-muted">{label}</p>
      <p className={`mt-1 text-lg font-extrabold tabular ${tone ? 'text-game-green' : ''}`}>
        {value}
      </p>
    </div>
  );
}

function Row({
  href,
  icon,
  label,
  value,
  badge,
}: {
  href: string;
  icon: React.ReactNode;
  label: string;
  value?: string;
  badge?: number;
}) {
  return (
    <Link href={href} className="flex items-center gap-3 px-4 py-3.5 text-sm font-semibold">
      <span>{icon}</span>
      <span className="flex-1">{label}</span>
      {badge ? (
        <span className="grid h-5 min-w-5 place-items-center rounded-full bg-brand px-1.5 text-[11px] font-bold text-white">
          {badge}
        </span>
      ) : null}
      {value ? <span className="text-ink-muted">{value}</span> : null}
      <ChevronRight className="h-4 w-4 text-ink-muted" />
    </Link>
  );
}

function Service({ icon, label, href }: { icon: React.ReactNode; label: string; href: string }) {
  return (
    <Link href={href} className="flex flex-col items-center gap-2 text-center">
      <span className="grid h-11 w-11 place-items-center rounded-xl bg-brand-soft text-brand">
        {icon}
      </span>
      <span className="text-[12px] font-semibold leading-tight">{label}</span>
    </Link>
  );
}

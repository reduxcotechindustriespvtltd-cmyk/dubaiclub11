'use client';

import Link from 'next/link';
import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ChevronLeft,
  ChevronRight,
  Gift,
  Mail,
  Megaphone,
  Star,
  Target,
  Ticket,
  Trophy,
} from 'lucide-react';
import { COIN_NOTICE } from '@gamezone/shared';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { formatCoins } from '@/lib/format';
import { GameCover, gameTagline } from '@/components/game-cover';
import { useAuthSheet } from '@/components/auth-sheet';

interface CatalogEntry {
  slug: string;
  name: string;
  category: string;
}

interface Announcement {
  id: string;
  title: string;
  body: string;
}

interface LeaderRow {
  rank: number;
  username: string;
  displayName: string | null;
  coinsWon: string;
}

const HREF: Record<string, string> = {
  'colour-30s': '/games/colour/30s',
  'colour-1m': '/games/colour/1m',
  'colour-3m': '/games/colour/3m',
  'colour-5m': '/games/colour/5m',
  skyward: '/games/crash',
  dice: '/games/dice',
  mines: '/games/mines',
  limbo: '/games/limbo',
  plinko: '/games/plinko',
  keno: '/games/keno',
};

/** Shown when the catalogue cannot be reached, so the lobby is never an empty screen. */
const FALLBACK: CatalogEntry[] = [
  { slug: 'colour-30s', name: 'Colour Prediction 30s', category: 'colour' },
  { slug: 'colour-1m', name: 'Colour Prediction 1 min', category: 'colour' },
  { slug: 'colour-3m', name: 'Colour Prediction 3 min', category: 'colour' },
  { slug: 'colour-5m', name: 'Colour Prediction 5 min', category: 'colour' },
  { slug: 'skyward', name: 'Skyward', category: 'crash' },
  { slug: 'dice', name: 'Dice', category: 'originals' },
  { slug: 'mines', name: 'Mines', category: 'originals' },
  { slug: 'limbo', name: 'Limbo', category: 'originals' },
  { slug: 'plinko', name: 'Plinko', category: 'originals' },
  { slug: 'keno', name: 'Keno', category: 'originals' },
];

const CATEGORIES = [
  { key: 'all', label: 'Lobby' },
  { key: 'colour', label: 'Colour' },
  { key: 'crash', label: 'Crash' },
  { key: 'originals', label: 'Originals' },
];

const SECTIONS = [
  {
    key: 'colour',
    title: 'Colour prediction',
    blurb: 'Every round publishes its hash before betting opens, and its seed afterwards.',
    icon: <Ticket className="h-7 w-7 text-brand" />,
  },
  {
    key: 'crash',
    title: 'Crash',
    blurb: 'One published hash chain fixes every round before the first one is played.',
    icon: <Trophy className="h-7 w-7 text-brand" />,
  },
  {
    key: 'originals',
    title: 'Originals',
    blurb: 'Your own client seed, a hashed server seed and a nonce decide every result.',
    icon: <Star className="h-7 w-7 text-brand" />,
  },
];

export default function LobbyPage() {
  const { player, loading } = useAuth();
  const [games, setGames] = useState<CatalogEntry[] | null>(null);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [leaders, setLeaders] = useState<LeaderRow[]>([]);
  const [category, setCategory] = useState('all');

  useEffect(() => {
    void api<CatalogEntry[]>('/content/games')
      .then((list) => setGames(list.length > 0 ? list : FALLBACK))
      .catch(() => setGames(FALLBACK));
    void api<Announcement[]>('/content/announcements')
      .then(setAnnouncements)
      .catch(() => setAnnouncements([]));
    void api<LeaderRow[]>('/leaderboard/daily?take=10')
      .then(setLeaders)
      .catch(() => setLeaders([]));
  }, []);

  const catalogue = games ?? FALLBACK;
  const signedIn = Boolean(player);
  const shown = SECTIONS.filter((section) => category === 'all' || section.key === category);

  return (
    <div className="space-y-4 bg-surface pb-4">
      <Suspense fallback={null}>
        <GateHandoff signedIn={signedIn} loading={loading} />
      </Suspense>

      <AnnouncementBar announcement={announcements[0]} />
      <Banner signedIn={signedIn} />
      <QuickTiles />
      <CategoryStrip active={category} onChange={setCategory} />

      {category === 'all' ? (
        <Recommended games={catalogue} signedIn={signedIn} />
      ) : null}

      {shown.map((section) => (
        <GameSection
          key={section.key}
          title={section.title}
          blurb={section.blurb}
          icon={section.icon}
          games={catalogue.filter((game) => game.category === section.key)}
          signedIn={signedIn}
        />
      ))}

      <Winners leaders={leaders} />
      <Podium leaders={leaders} />
      <Blurb />
    </div>
  );
}

/**
 * A player sent here by the guard on a game route arrives with the game in `?login=`.
 * Ask for the sign-in straight away, then drop the parameter so a refresh does not
 * raise the sheet a second time.
 */
function GateHandoff({ signedIn, loading }: { signedIn: boolean; loading: boolean }) {
  const requested = useSearchParams().get('login');
  const { openLogin } = useAuthSheet();
  const router = useRouter();

  useEffect(() => {
    if (loading || !requested) return;
    if (!signedIn) openLogin(requested.startsWith('/') ? requested : undefined);
    router.replace('/');
  }, [loading, signedIn, requested, openLogin, router]);

  return null;
}

function AnnouncementBar({ announcement }: { announcement?: Announcement }) {
  const { player } = useAuth();
  const [unread, setUnread] = useState(0);

  useEffect(() => {
    if (!player) {
      setUnread(0);
      return;
    }
    void api<{ count: number }>('/notifications/unread-count')
      .then((result) => setUnread(result.count))
      .catch(() => setUnread(0));
  }, [player]);

  return (
    <div className="flex items-center gap-3 bg-surface-raised px-4 py-2.5 text-sm">
      <Megaphone className="h-5 w-5 shrink-0 text-ink-muted" />
      <p className="min-w-0 flex-1 truncate text-ink-muted">
        {announcement
          ? `${announcement.title} — ${announcement.body}`
          : 'Coins are free here: a signup bonus, a daily reward, missions and referrals.'}
      </p>
      <Link href="/notifications" aria-label="Notifications" className="relative shrink-0">
        <Mail className="h-5 w-5 text-ink-muted" />
        {unread > 0 ? (
          <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-brand ring-2 ring-surface-raised" />
        ) : null}
      </Link>
    </div>
  );
}

/** Our own promotion, stating what the economy actually pays. */
function Banner({ signedIn }: { signedIn: boolean }) {
  return (
    <div className="px-4">
      <Link
        href={signedIn ? '/wallet' : '/register'}
        className="relative block overflow-hidden rounded-xl p-5 text-white"
        style={{
          backgroundImage:
            'linear-gradient(110deg, rgb(var(--brand-from)), rgb(var(--brand-to)) 60%, #f7b267)',
        }}
      >
        <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-white/80">
          Free to play
        </p>
        <p className="mt-1 text-2xl font-extrabold leading-tight drop-shadow">
          1,000 coins to start
        </p>
        <p className="mt-1 text-sm text-white/90">
          Then 200 more every day, plus missions and referrals.
        </p>
        <span className="mt-3 inline-block rounded-full bg-white px-4 py-2 text-sm font-bold text-brand">
          {signedIn ? 'Collect your coins' : 'Create an account'}
        </span>
        <Gift aria-hidden className="absolute -right-3 -top-3 h-28 w-28 text-white/15" />
      </Link>
    </div>
  );
}

function QuickTiles() {
  return (
    <div className="grid grid-cols-2 gap-3 px-4">
      <Link
        href="/wallet"
        className="flex items-center gap-2.5 rounded-xl px-4 py-3.5 text-[15px] font-bold text-white"
        style={{ backgroundImage: 'linear-gradient(100deg, #f0845c, #f5a65c)' }}
      >
        <Gift className="h-7 w-7" />
        Daily reward
      </Link>
      <Link
        href="/missions"
        className="flex items-center gap-2.5 rounded-xl px-4 py-3.5 text-[15px] font-bold text-white"
        style={{ backgroundImage: 'linear-gradient(100deg, #a855f7, #d946ef)' }}
      >
        <Target className="h-7 w-7" />
        Missions
      </Link>
    </div>
  );
}

function CategoryStrip({
  active,
  onChange,
}: {
  active: string;
  onChange: (key: string) => void;
}) {
  return (
    <div className="rail bg-surface-raised px-4 py-3">
      {CATEGORIES.map((item) => (
        <button
          key={item.key}
          type="button"
          onClick={() => onChange(item.key)}
          className={`shrink-0 rounded-lg px-4 py-2.5 text-[15px] font-bold transition-colors ${
            active === item.key
              ? 'bg-surface text-brand shadow-[0_1px_4px_rgba(16,24,40,0.12)]'
              : 'text-ink-muted'
          }`}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}

function SectionBar({
  icon,
  title,
  blurb,
}: {
  icon: React.ReactNode;
  title: string;
  blurb?: string;
}) {
  return (
    <div className="mb-3 flex items-start gap-2.5 px-4">
      <span className="mt-0.5 shrink-0">{icon}</span>
      <div className="min-w-0">
        <h2 className="text-[17px] font-extrabold">{title}</h2>
        {blurb ? <p className="text-[13px] leading-snug text-ink-muted">{blurb}</p> : null}
      </div>
    </div>
  );
}

function Recommended({ games, signedIn }: { games: CatalogEntry[]; signedIn: boolean }) {
  const picks = ['skyward', 'colour-1m', 'mines']
    .map((slug) => games.find((game) => game.slug === slug))
    .filter(Boolean) as CatalogEntry[];

  return (
    <section>
      <div className="mb-3 flex items-center justify-between px-4">
        <h2 className="flex items-center gap-2 text-[17px] font-extrabold">
          <Star className="h-6 w-6 fill-[#f5b301] text-[#f5b301]" />
          Recommended games
        </h2>
        <div className="flex gap-1.5">
          <span className="grid h-8 w-8 place-items-center rounded-md border border-line text-ink-muted">
            <ChevronLeft className="h-4 w-4" />
          </span>
          <span className="grid h-8 w-8 place-items-center rounded-md border border-line text-ink-muted">
            <ChevronRight className="h-4 w-4" />
          </span>
        </div>
      </div>
      <div className="rail px-4">
        {picks.map((game) => (
          <div key={game.slug} className="w-[46%] shrink-0">
            <GameTile game={game} href={HREF[game.slug]} signedIn={signedIn} />
          </div>
        ))}
      </div>
    </section>
  );
}

function GameSection({
  title,
  blurb,
  icon,
  games,
  signedIn,
}: {
  title: string;
  blurb: string;
  icon: React.ReactNode;
  games: CatalogEntry[];
  signedIn: boolean;
}) {
  if (games.length === 0) return null;

  return (
    <section>
      <SectionBar icon={icon} title={title} blurb={blurb} />
      <ul className="grid grid-cols-2 gap-3 px-4">
        {games.map((game) => (
          <li key={game.slug}>
            <GameTile game={game} href={HREF[game.slug]} signedIn={signedIn} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function GameTile({
  game,
  href,
  signedIn,
}: {
  game: CatalogEntry;
  href?: string;
  signedIn: boolean;
}) {
  const tile = (
    <GameCover
      game={game.slug}
      className="flex h-36 flex-col justify-end rounded-xl p-3 transition-transform active:scale-[0.98]"
    >
      <p className="text-[15px] font-bold leading-tight text-white drop-shadow-sm">{game.name}</p>
      <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-white/75">
        {href ? gameTagline(game.slug) ?? 'Provably fair' : 'Coming soon'}
      </p>
    </GameCover>
  );

  if (!href) return tile;
  return (
    <GameLink href={href} label={game.name} signedIn={signedIn}>
      {tile}
    </GameLink>
  );
}

/**
 * A game opens for a signed-in player and asks everyone else to sign in first — in a
 * sheet over the lobby, rather than by navigating them somewhere else.
 */
function GameLink({
  href,
  label,
  signedIn,
  children,
}: {
  href: string;
  label: string;
  signedIn: boolean;
  children: React.ReactNode;
}) {
  const { openLogin } = useAuthSheet();

  if (signedIn) {
    return (
      <Link href={href} aria-label={label} className="block">
        {children}
      </Link>
    );
  }

  return (
    <button
      type="button"
      aria-label={label}
      onClick={() => openLogin(href, label)}
      className="block w-full text-left"
    >
      {children}
    </button>
  );
}

/** Real wins from the daily leaderboard. An empty board says so rather than inventing rows. */
function Winners({ leaders }: { leaders: LeaderRow[] }) {
  return (
    <section>
      <SectionBar icon={<Trophy className="h-7 w-7 text-brand" />} title="Winning information" />
      <div className="mx-4 overflow-hidden rounded-xl bg-surface-raised">
        <div className="grid grid-cols-[1fr_1fr_auto] gap-3 border-b border-line px-4 py-3 text-sm font-bold">
          <span>Player</span>
          <span>Window</span>
          <span className="text-right">Coins won</span>
        </div>
        {leaders.length === 0 ? (
          <p className="px-4 py-5 text-center text-sm text-ink-muted">
            No wins recorded yet today.
          </p>
        ) : (
          leaders.slice(0, 8).map((row) => (
            <div
              key={row.username}
              className="grid grid-cols-[1fr_1fr_auto] gap-3 border-b border-line px-4 py-3 text-sm last:border-0"
            >
              <span className="min-w-0 truncate text-ink-muted">{row.displayName ?? row.username}</span>
              <span className="text-ink-muted">Today</span>
              <span className="text-right font-bold tabular text-brand">
                {formatCoins(row.coinsWon)}
              </span>
            </div>
          ))
        )}
      </div>
    </section>
  );
}

function Podium({ leaders }: { leaders: LeaderRow[] }) {
  if (leaders.length === 0) return null;

  const [first, second, third] = leaders;
  const steps = [
    { row: second, place: 2, height: 'h-20', tint: 'from-[#f9a826]/25' },
    { row: first, place: 1, height: 'h-28', tint: 'from-brand/25' },
    { row: third, place: 3, height: 'h-16', tint: 'from-[#f7c873]/25' },
  ].filter((step) => step.row);

  return (
    <section>
      <SectionBar icon={<Trophy className="h-7 w-7 text-brand" />} title="Today's top players" />
      <div className="mx-4 rounded-xl bg-surface-raised p-4">
        <div className="flex items-end gap-2">
          {steps.map((step) => (
            <div key={step.place} className="min-w-0 flex-1 text-center">
              <span className="mx-auto mb-1.5 grid h-12 w-12 place-items-center rounded-full bg-brand-soft text-lg font-extrabold text-brand">
                {(step.row?.displayName ?? step.row?.username ?? '?').slice(0, 1).toUpperCase()}
              </span>
              <div
                className={`rounded-t-xl bg-gradient-to-b ${step.tint} to-transparent px-2 pt-2 ${step.height}`}
              >
                <p className="text-2xl font-extrabold text-brand">{step.place}</p>
                <p className="truncate px-1 text-[11px] font-semibold">
                  {step.row?.displayName ?? step.row?.username}
                </p>
                <p className="truncate text-[11px] font-bold tabular text-brand">
                  {formatCoins(step.row?.coinsWon ?? '0')}
                </p>
              </div>
            </div>
          ))}
        </div>

        <ul className="mt-2">
          {leaders.slice(3, 10).map((row) => (
            <li
              key={row.username}
              className="flex items-center gap-3 border-t border-line py-2.5 text-sm"
            >
              <span className="w-5 text-ink-muted">{row.rank}</span>
              <span className="grid h-8 w-8 place-items-center rounded-full bg-surface-sunken text-xs font-bold">
                {(row.displayName ?? row.username).slice(0, 1).toUpperCase()}
              </span>
              <span className="min-w-0 flex-1 truncate">{row.displayName ?? row.username}</span>
              <span className="font-bold tabular text-brand">{formatCoins(row.coinsWon)}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function Blurb() {
  return (
    <section className="mx-4 rounded-xl bg-surface-raised p-4 text-[13px] leading-relaxed text-ink-muted">
      <span className="mx-auto mb-3 grid h-11 w-11 place-items-center rounded-full border-2 border-brand text-sm font-extrabold text-brand">
        +18
      </span>
      <ul className="space-y-2">
        <li>
          GameZone runs colour prediction, a crash game and five originals. Every result comes
          from a published algorithm you can recompute yourself on the verification page.
        </li>
        <li>{COIN_NOTICE}</li>
        <li className="font-semibold text-brand">
          You must be 18 or older to play. Play for fun, not as a way to earn.
        </li>
      </ul>
    </section>
  );
}

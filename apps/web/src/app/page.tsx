'use client';

import Link from 'next/link';
import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { COIN_NOTICE } from '@gamezone/shared';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { useCountdown } from '@/lib/use-colour-round';
import { formatCountdown } from '@/lib/format';
import { GameCover, gameTagline } from '@/components/game-cover';
import { useAuthSheet } from '@/components/auth-sheet';
import { SectionHeading } from '@/components/ui';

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

const CATEGORY_LABEL: Record<string, string> = {
  colour: 'Colour prediction',
  crash: 'Crash',
  originals: 'Originals',
};

/** The order categories appear in, whatever order the catalogue returns them. */
const CATEGORY_ORDER = ['colour', 'crash', 'originals'];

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

export default function LobbyPage() {
  const { player, loading } = useAuth();
  const [games, setGames] = useState<CatalogEntry[] | null>(null);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);

  useEffect(() => {
    void api<CatalogEntry[]>('/content/games')
      .then((list) => setGames(list.length > 0 ? list : FALLBACK))
      .catch(() => setGames(FALLBACK));
    void api<Announcement[]>('/content/announcements')
      .then(setAnnouncements)
      .catch(() => setAnnouncements([]));
  }, []);

  const catalogue = games ?? FALLBACK;
  const byCategory = catalogue.reduce<Record<string, CatalogEntry[]>>((acc, game) => {
    (acc[game.category] ??= []).push(game);
    return acc;
  }, {});
  // Skyward leads when it is in the catalogue; otherwise whatever the first playable game is.
  const featured =
    catalogue.find((game) => game.slug === 'skyward' && HREF[game.slug]) ??
    catalogue.find((game) => HREF[game.slug]);

  const categories = Object.keys(byCategory).sort(
    (a, b) =>
      (CATEGORY_ORDER.indexOf(a) + 1 || 99) - (CATEGORY_ORDER.indexOf(b) + 1 || 99),
  );

  return (
    <div className="space-y-6 px-4 py-4">
      {/* Reading the URL opts a page out of prerendering unless it sits behind a
          boundary, and the lobby is worth prerendering. */}
      <Suspense fallback={null}>
        <GateHandoff signedIn={Boolean(player)} loading={loading} />
      </Suspense>

      {player ? null : <SignUpHero />}

      {announcements.length > 0 ? (
        <section className="card flex items-start gap-3 p-4">
          <span aria-hidden className="text-lg">
            📣
          </span>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold">{announcements[0]?.title}</h2>
            <p className="mt-0.5 text-sm text-ink-muted">{announcements[0]?.body}</p>
          </div>
        </section>
      ) : null}

      {featured ? (
        <FeaturedGame
          game={featured}
          href={HREF[featured.slug] as string}
          signedIn={Boolean(player)}
        />
      ) : null}

      <LiveNow />

      {games === null ? (
        <div className="grid grid-cols-2 gap-3">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="skeleton h-32" />
          ))}
        </div>
      ) : (
        categories.map((category) => (
          <section key={category}>
            <SectionHeading title={CATEGORY_LABEL[category] ?? category} />
            <ul className="grid grid-cols-2 gap-3">
              {byCategory[category]?.map((game) => (
                <li key={game.slug}>
                  <GameTile game={game} href={HREF[game.slug]} signedIn={Boolean(player)} />
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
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
      className="flex h-44 flex-col justify-end rounded-xl border border-white/10 p-3.5 shadow-card transition-transform active:scale-[0.98]"
    >
      <p className="text-[15px] font-bold leading-tight text-white drop-shadow-sm">{game.name}</p>
      <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-white/70">
        {href ? gameTagline(game.slug) ?? 'Provably fair' : 'Coming soon'}
      </p>
    </GameCover>
  );

  if (!href) return tile;
  return <GameLink href={href} label={game.name} signedIn={signedIn}>{tile}</GameLink>;
}

/** The one game given the full width, so the lobby opens on something to look at. */
function FeaturedGame({
  game,
  href,
  signedIn,
}: {
  game: CatalogEntry;
  href: string;
  signedIn: boolean;
}) {
  return (
    <GameLink href={href} label={game.name} signedIn={signedIn}>
      <GameCover
        game={game.slug}
        variant="banner"
        className="flex h-56 flex-col justify-end rounded-xl border border-white/10 p-5 shadow-card transition-transform active:scale-[0.99]"
      >
        <span className="mb-2 w-fit rounded-full bg-white/15 px-2.5 py-1 text-[10px] font-bold uppercase tracking-widest text-white backdrop-blur">
          Featured
        </span>
        <p className="text-2xl font-extrabold leading-tight text-white drop-shadow">{game.name}</p>
        <p className="mt-1 text-sm text-white/80">{gameTagline(game.slug) ?? 'Provably fair'}</p>
        <span className="btn mt-3 w-fit bg-white px-5 py-2.5 text-slate-900">Play now</span>
      </GameCover>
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
      onClick={() => openLogin(href)}
      className="block w-full text-left"
    >
      {children}
    </button>
  );
}

function SignUpHero() {
  return (
    <section className="relative isolate overflow-hidden rounded-xl border border-white/10 p-5 text-white shadow-card">
      <svg
        viewBox="0 0 320 200"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden
        className="absolute inset-0 -z-10 h-full w-full"
      >
        <defs>
          <linearGradient id="hero-wash" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#7c3aed" />
            <stop offset="55%" stopColor="#4f46e5" />
            <stop offset="100%" stopColor="#0f766e" />
          </linearGradient>
          <radialGradient id="hero-glow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#fff" stopOpacity="0.4" />
            <stop offset="100%" stopColor="#fff" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width="320" height="200" fill="url(#hero-wash)" />
        <circle cx="268" cy="36" r="92" fill="url(#hero-glow)" />

        {/* A small pile of coins: what a new account is actually given. */}
        {[
          { cx: 262, cy: 150, r: 26 },
          { cx: 294, cy: 118, r: 21 },
          { cx: 236, cy: 104, r: 17 },
        ].map((coin) => (
          <g key={coin.cx}>
            <circle cx={coin.cx} cy={coin.cy + 3} r={coin.r} fill="#000" fillOpacity="0.2" />
            <circle cx={coin.cx} cy={coin.cy} r={coin.r} fill="#f0b90b" />
            <circle cx={coin.cx} cy={coin.cy} r={coin.r * 0.68} fill="#fcd34d" />
            <text
              x={coin.cx}
              y={coin.cy + coin.r * 0.33}
              textAnchor="middle"
              fontSize={coin.r * 0.9}
              fontWeight="800"
              fill="#78350f"
              fontFamily="system-ui, sans-serif"
            >
              G
            </text>
          </g>
        ))}
      </svg>
      <div className="absolute inset-0 -z-10 bg-gradient-to-r from-black/45 via-black/10 to-transparent" />

      <h1 className="max-w-[72%] text-[26px] font-extrabold leading-[1.1] tracking-tight drop-shadow">
        Play for free.
        <br />
        Win coins.
      </h1>
      <p className="mt-2 max-w-[78%] text-[13px] leading-snug text-white/85">{COIN_NOTICE}</p>
      <div className="mt-4 flex flex-wrap gap-2">
        <Link href="/register" className="btn bg-white px-5 py-2.5 text-slate-900">
          Claim 1,000 free coins
        </Link>
        <Link
          href="/login"
          className="btn border border-white/25 bg-white/10 px-5 py-2.5 text-white backdrop-blur"
        >
          Sign in
        </Link>
      </div>
    </section>
  );
}

/**
 * A strip of what is actually happening right now: the next colour round and the last
 * crash multipliers. It makes the lobby feel live without a second socket connection.
 */
function LiveNow() {
  const [locksAt, setLocksAt] = useState<string | undefined>();
  const [crashes, setCrashes] = useState<number[]>([]);
  const remaining = useCountdown(locksAt);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      const [round, history] = await Promise.all([
        api<{ locksAt: string } | null>('/games/colour/1m/current').catch(() => null),
        api<Array<{ crashPoint: number | null }>>('/games/crash/history?take=8').catch(() => []),
      ]);
      if (cancelled) return;
      setLocksAt(round?.locksAt);
      setCrashes(history.map((entry) => entry.crashPoint ?? 0).filter(Boolean));
    }

    void load();
    const timer = setInterval(load, 15_000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, []);

  if (!locksAt && crashes.length === 0) return null;

  return (
    <section>
      <SectionHeading title="Live now" />
      <div className="grid grid-cols-2 gap-3">
        {locksAt ? (
          <Link href="/games/colour/1m" className="card flex flex-col justify-between p-3">
            <p className="text-xs font-semibold text-ink-muted">Colour 1 min</p>
            <p className="text-2xl font-extrabold tabular">{formatCountdown(remaining)}</p>
            <p className="text-[11px] text-ink-muted">until betting closes</p>
          </Link>
        ) : null}
        {crashes.length > 0 ? (
          <Link href="/games/crash" className="card flex flex-col justify-between p-3">
            <p className="text-xs font-semibold text-ink-muted">Skyward</p>
            <div className="my-1 flex flex-wrap gap-1">
              {crashes.slice(0, 4).map((value, index) => (
                <span
                  key={index}
                  className={`rounded px-1.5 py-0.5 text-[11px] font-bold tabular ${
                    value >= 2
                      ? 'bg-game-green/15 text-game-green'
                      : 'bg-game-red/15 text-game-red'
                  }`}
                >
                  {value.toFixed(2)}×
                </span>
              ))}
            </div>
            <p className="text-[11px] text-ink-muted">recent rounds</p>
          </Link>
        ) : null}
      </div>
    </section>
  );
}

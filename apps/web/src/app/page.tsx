'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { COIN_NOTICE } from '@gamezone/shared';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { useCountdown } from '@/lib/use-colour-round';
import { formatCoins, formatCountdown } from '@/lib/format';
import { GameArt, gameTagline } from '@/components/game-art';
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
  const { player } = useAuth();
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
  const categories = Object.keys(byCategory).sort(
    (a, b) =>
      (CATEGORY_ORDER.indexOf(a) + 1 || 99) - (CATEGORY_ORDER.indexOf(b) + 1 || 99),
  );

  return (
    <div className="space-y-6 px-4 py-4">
      {player ? <WelcomeBack balance={player.balance} /> : <SignUpHero />}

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
                  <GameTile game={game} href={HREF[game.slug]} />
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}

function GameTile({ game, href }: { game: CatalogEntry; href?: string }) {
  const tile = (
    <GameArt
      game={game.slug}
      className="flex h-32 flex-col justify-end rounded-2xl p-3 shadow-card transition-transform active:scale-[0.98]"
    >
      <div className="relative">
        <p className="text-sm font-bold leading-tight text-white drop-shadow">{game.name}</p>
        <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-white/75">
          {href ? gameTagline(game.slug) ?? 'Provably fair' : 'Coming soon'}
        </p>
      </div>
    </GameArt>
  );

  return href ? (
    <Link href={href} aria-label={game.name}>
      {tile}
    </Link>
  ) : (
    tile
  );
}

function SignUpHero() {
  return (
    <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-game-violet via-indigo-500 to-game-green p-5 text-white shadow-card">
      <h1 className="text-2xl font-extrabold leading-tight">Play for free. Win coins.</h1>
      <p className="mt-1.5 text-sm text-white/90">{COIN_NOTICE}</p>
      <div className="mt-4 flex flex-wrap gap-2">
        <Link
          href="/register"
          className="btn rounded-full bg-white px-5 py-2.5 text-sm text-game-violet"
        >
          Create an account — 1,000 free coins
        </Link>
        <Link
          href="/login"
          className="btn rounded-full bg-black/25 px-5 py-2.5 text-sm text-white backdrop-blur"
        >
          Sign in
        </Link>
      </div>
    </section>
  );
}

function WelcomeBack({ balance }: { balance: string }) {
  return (
    <section className="card flex items-center gap-3 p-4">
      <div className="min-w-0 flex-1">
        <p className="label-muted">Your balance</p>
        <p className="text-2xl font-extrabold tabular">{formatCoins(balance)}</p>
      </div>
      <Link href="/wallet" className="btn-secondary px-4 py-2 text-sm">
        Free coins
      </Link>
      <Link href="/missions" className="btn-primary px-4 py-2 text-sm">
        Missions
      </Link>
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

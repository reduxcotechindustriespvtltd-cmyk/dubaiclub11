'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { COIN_NOTICE } from '@gamezone/shared';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';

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

export default function LobbyPage() {
  const { player } = useAuth();
  const [games, setGames] = useState<CatalogEntry[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);

  useEffect(() => {
    void api<CatalogEntry[]>('/content/games').then(setGames).catch(() => setGames([]));
    void api<Announcement[]>('/content/announcements')
      .then(setAnnouncements)
      .catch(() => setAnnouncements([]));
  }, []);

  const byCategory = games.reduce<Record<string, CatalogEntry[]>>((acc, game) => {
    (acc[game.category] ??= []).push(game);
    return acc;
  }, {});

  return (
    <div className="space-y-6 px-4 py-4">
      {!player ? (
        <section className="rounded-2xl bg-gradient-to-br from-game-violet to-game-green p-5 text-white">
          <h1 className="text-xl font-bold">Play for free. Win coins.</h1>
          <p className="mt-1 text-sm opacity-90">{COIN_NOTICE}</p>
          <Link
            href="/register"
            className="mt-4 inline-block rounded-full bg-white px-5 py-2 text-sm font-semibold text-game-violet"
          >
            Create an account — 1,000 free coins
          </Link>
        </section>
      ) : null}

      {announcements.length > 0 ? (
        <section className="rounded-xl bg-surface-raised p-4">
          <h2 className="text-sm font-semibold">{announcements[0]?.title}</h2>
          <p className="mt-1 text-sm text-ink-muted">{announcements[0]?.body}</p>
        </section>
      ) : null}

      {Object.entries(byCategory).map(([category, entries]) => (
        <section key={category}>
          <h2 className="mb-2 text-sm font-semibold text-ink-muted">
            {CATEGORY_LABEL[category] ?? category}
          </h2>
          <ul className="grid grid-cols-2 gap-3">
            {entries.map((game) => {
              const href = HREF[game.slug];
              const card = (
                <div className="flex h-24 flex-col justify-end rounded-xl bg-surface-raised p-3">
                  <p className="text-sm font-semibold">{game.name}</p>
                  {!href ? <p className="text-[11px] text-ink-muted">Coming soon</p> : null}
                </div>
              );
              return (
                <li key={game.slug}>
                  {href ? <Link href={href}>{card}</Link> : card}
                </li>
              );
            })}
          </ul>
        </section>
      ))}

      {games.length === 0 ? (
        <section>
          <h2 className="mb-2 text-sm font-semibold text-ink-muted">Colour prediction</h2>
          <ul className="grid grid-cols-2 gap-3">
            {['30s', '1m', '3m', '5m'].map((slug) => (
              <li key={slug}>
                <Link href={`/games/colour/${slug}`}>
                  <div className="flex h-24 flex-col justify-end rounded-xl bg-surface-raised p-3">
                    <p className="text-sm font-semibold">Colour {slug}</p>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

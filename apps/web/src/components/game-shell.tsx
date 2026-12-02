'use client';

import Link from 'next/link';
import { useGameArt } from '@/lib/use-game-art';
import { GameCover } from './game-cover';
import { FairIcon } from './icons';

/** Common frame for the single-player games: artwork header, fairness link, children. */
export function GameShell({
  game,
  title,
  subtitle,
  children,
}: {
  game: string;
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  // Artwork an operator uploaded wins over the drawn cover, exactly as it does on the
  // lobby tile, so one upload changes both.
  const art = useGameArt(game);

  return (
    <div className="px-4 py-4">
      <GameCover
        game={game}
        variant="banner"
        image={art}
        className="mb-4 flex h-40 flex-col justify-end rounded-xl border border-white/10 p-4 shadow-card"
      >
        <h1 className="text-2xl font-extrabold tracking-tight text-white drop-shadow">{title}</h1>
        <p className="mt-0.5 max-w-[88%] text-sm text-white/80">{subtitle}</p>
        <Link
          href="/profile/seeds"
          className="mt-2.5 inline-flex w-fit items-center gap-1.5 rounded-lg bg-white/15 px-2.5 py-1.5 text-[11px] font-semibold text-white backdrop-blur"
        >
          <FairIcon className="h-3.5 w-3.5" /> Your seeds and fairness settings
        </Link>
      </GameCover>

      {children}
    </div>
  );
}

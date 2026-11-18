import Link from 'next/link';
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
  return (
    <div className="px-4 py-4">
      <GameCover
        game={game}
        variant="banner"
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

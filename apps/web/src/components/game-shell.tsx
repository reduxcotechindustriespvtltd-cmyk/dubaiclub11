import Link from 'next/link';
import { GameCover } from './game-cover';
import { LockIcon } from './icons';
import { SignInCta } from './ui';

/**
 * Common frame for the single-player games: artwork header, fairness link, children.
 * `signedIn` decides whether the game or a sign-in prompt is shown, so no game screen
 * can render as an empty page for a signed-out visitor.
 */
export function GameShell({
  game,
  title,
  subtitle,
  signedIn,
  children,
}: {
  game: string;
  title: string;
  subtitle: string;
  signedIn: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="px-4 py-4">
      <GameCover
        game={game}
        variant="banner"
        className="mb-4 flex h-40 flex-col justify-end rounded-2xl border border-white/10 p-4 shadow-card"
      >
        <h1 className="text-2xl font-extrabold tracking-tight text-white drop-shadow">{title}</h1>
        <p className="mt-0.5 max-w-[88%] text-sm text-white/80">{subtitle}</p>
        <Link
          href="/profile/seeds"
          className="mt-2.5 inline-flex w-fit items-center gap-1.5 rounded-full bg-white/15 px-3 py-1.5 text-[11px] font-semibold text-white backdrop-blur"
        >
          <LockIcon className="h-3.5 w-3.5" /> Your seeds and fairness settings
        </Link>
      </GameCover>

      {signedIn ? children : <SignInCta message={`Sign in to play ${title}.`} />}
    </div>
  );
}

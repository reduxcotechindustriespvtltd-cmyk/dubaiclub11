import Link from 'next/link';
import { GameArt } from './game-art';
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
      <GameArt game={game} className="mb-4 rounded-2xl p-4 pt-5">
        <div className="relative">
          <h1 className="text-2xl font-extrabold tracking-tight text-white drop-shadow">{title}</h1>
          <p className="mt-0.5 max-w-[80%] text-sm text-white/85">{subtitle}</p>
          <Link
            href="/profile/seeds"
            className="mt-2 inline-flex items-center gap-1 rounded-full bg-black/35 px-2.5 py-1 text-[11px] font-semibold text-white/90 backdrop-blur"
          >
            🔒 Your seeds and fairness settings
          </Link>
        </div>
      </GameArt>

      {signedIn ? children : <SignInCta message={`Sign in to play ${title}.`} />}
    </div>
  );
}

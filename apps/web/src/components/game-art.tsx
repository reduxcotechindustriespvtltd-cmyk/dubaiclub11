/**
 * Per-game artwork. Inline SVG rather than image files: it is a few hundred bytes, it
 * scales to any tile size, and it needs no extra request on a phone connection.
 *
 * Each game owns a gradient and a mark so a tile is recognisable before its label is read.
 */

export type GameKey =
  | 'colour-30s'
  | 'colour-1m'
  | 'colour-3m'
  | 'colour-5m'
  | 'skyward'
  | 'dice'
  | 'mines'
  | 'limbo'
  | 'plinko'
  | 'keno';

interface Art {
  /** Tailwind gradient classes for the tile background. */
  gradient: string;
  /** A short line used on the game screen header. */
  tagline: string;
  mark: (id: string) => React.ReactNode;
}

const colourMark = (id: string) => (
  <>
    <defs>
      <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stopColor="#16c784" />
        <stop offset="50%" stopColor="#8b5cf6" />
        <stop offset="100%" stopColor="#ea3943" />
      </linearGradient>
    </defs>
    <circle cx="32" cy="32" r="21" fill="none" stroke={`url(#${id})`} strokeWidth="9" />
    <circle cx="32" cy="32" r="7" fill="#fff" fillOpacity="0.9" />
  </>
);

const ART: Record<GameKey, Art> = {
  'colour-30s': { gradient: 'from-emerald-500/80 to-violet-600/80', tagline: 'Thirty-second rounds', mark: colourMark },
  'colour-1m': { gradient: 'from-violet-500/80 to-fuchsia-600/80', tagline: 'One-minute rounds', mark: colourMark },
  'colour-3m': { gradient: 'from-sky-500/80 to-violet-600/80', tagline: 'Three-minute rounds', mark: colourMark },
  'colour-5m': { gradient: 'from-indigo-500/80 to-rose-500/80', tagline: 'Five-minute rounds', mark: colourMark },

  skyward: {
    gradient: 'from-orange-500/80 to-rose-600/80',
    // Deliberately not "cash out": the lobby guard in the end-to-end suite refuses that
    // wording on any link or button, because it is how a withdrawal affordance would read.
    tagline: 'Jump off before it falls',
    mark: (id) => (
      <>
        <defs>
          <linearGradient id={id} x1="0" y1="1" x2="1" y2="0">
            <stop offset="0%" stopColor="#fff" stopOpacity="0.35" />
            <stop offset="100%" stopColor="#fff" stopOpacity="0.95" />
          </linearGradient>
        </defs>
        <path d="M6 54 C 26 54, 42 40, 52 10" fill="none" stroke={`url(#${id})`} strokeWidth="6" strokeLinecap="round" />
        <circle cx="52" cy="11" r="7" fill="#fff" />
      </>
    ),
  },

  dice: {
    gradient: 'from-cyan-500/80 to-blue-600/80',
    tagline: 'Roll under or over your target',
    mark: () => (
      <>
        <rect x="12" y="12" width="40" height="40" rx="10" fill="#fff" fillOpacity="0.92" />
        {[
          [23, 23],
          [41, 23],
          [32, 32],
          [23, 41],
          [41, 41],
        ].map(([cx, cy]) => (
          <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="4" fill="#0b0e14" />
        ))}
      </>
    ),
  },

  mines: {
    gradient: 'from-slate-500/80 to-slate-800/90',
    tagline: 'Open tiles, avoid the mines',
    mark: () => (
      <>
        <circle cx="30" cy="36" r="15" fill="#fff" fillOpacity="0.92" />
        <rect x="27" y="14" width="6" height="10" rx="3" fill="#fff" fillOpacity="0.92" />
        <path d="M44 20 l8 -8 M48 12 l6 2 M48 12 l2 6" stroke="#f0b90b" strokeWidth="3" strokeLinecap="round" fill="none" />
      </>
    ),
  },

  limbo: {
    gradient: 'from-fuchsia-500/80 to-purple-700/80',
    tagline: 'How high will the draw go?',
    mark: () => (
      <>
        <path d="M10 48 L26 32 L38 40 L54 16" fill="none" stroke="#fff" strokeOpacity="0.92" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M40 16 H54 V30" fill="none" stroke="#fff" strokeOpacity="0.92" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
      </>
    ),
  },

  plinko: {
    gradient: 'from-amber-400/80 to-orange-600/80',
    tagline: 'Drop a ball and watch it fall',
    mark: () => (
      <>
        {[
          [32, 18],
          [23, 30],
          [41, 30],
          [14, 42],
          [32, 42],
          [50, 42],
        ].map(([cx, cy]) => (
          <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="3.5" fill="#fff" fillOpacity="0.55" />
        ))}
        <circle cx="32" cy="8" r="6" fill="#fff" />
      </>
    ),
  },

  keno: {
    gradient: 'from-teal-500/80 to-emerald-700/80',
    tagline: 'Pick numbers, ten of forty are drawn',
    mark: () => (
      <>
        <circle cx="24" cy="26" r="12" fill="#fff" fillOpacity="0.92" />
        <circle cx="42" cy="40" r="12" fill="#fff" fillOpacity="0.6" />
        <text x="24" y="31" textAnchor="middle" fontSize="13" fontWeight="700" fill="#0b0e14">7</text>
      </>
    ),
  },
};

export function gameArt(key: string): Art | null {
  return ART[key as GameKey] ?? null;
}

/** The artwork panel used on lobby tiles and as the header of each game screen. */
export function GameArt({
  game,
  className = '',
  children,
}: {
  game: string;
  className?: string;
  children?: React.ReactNode;
}) {
  const art = gameArt(game);
  const id = `art-${game}`;

  return (
    <div
      className={`relative overflow-hidden bg-gradient-to-br ${
        art?.gradient ?? 'from-slate-600/70 to-slate-800/80'
      } ${className}`}
    >
      {/* A soft vignette keeps white label text readable over every gradient. */}
      <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/10 to-transparent" />
      {art ? (
        <svg
          viewBox="0 0 64 64"
          aria-hidden
          className="absolute -right-2 -top-1 h-16 w-16 opacity-90 drop-shadow"
        >
          {art.mark(id)}
        </svg>
      ) : null}
      {children}
    </div>
  );
}

export function gameTagline(game: string): string | null {
  return gameArt(game)?.tagline ?? null;
}

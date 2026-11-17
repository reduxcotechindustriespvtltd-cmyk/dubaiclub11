/**
 * Cover art for every game.
 *
 * Illustrated inline SVG rather than image files: the whole set is a few kilobytes, it
 * stays sharp at any tile size, it costs no extra request on a phone connection, and it
 * recolours with the theme. Each scene is drawn in a 320x200 box and cropped to whatever
 * shape it is given, so the same artwork serves a lobby tile and a full-width banner.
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

interface Cover {
  /** The wash behind the illustration: [top-left, bottom-right]. */
  wash: [string, string];
  tagline: string;
  scene: (id: string) => React.ReactNode;
}

/** A soft light source at the top left, used by every scene for depth. */
const glow = (id: string, cx: number, cy: number, r: number, colour: string, opacity = 0.55) => (
  <>
    <radialGradient id={`${id}-glow`} cx="50%" cy="50%" r="50%">
      <stop offset="0%" stopColor={colour} stopOpacity={opacity} />
      <stop offset="100%" stopColor={colour} stopOpacity="0" />
    </radialGradient>
    <circle cx={cx} cy={cy} r={r} fill={`url(#${id}-glow)`} />
  </>
);

const COLOUR_DISCS = [
  { cx: 96, cy: 104, r: 34, fill: '#16c784', label: '7' },
  { cx: 168, cy: 78, r: 26, fill: '#8b5cf6', label: '5' },
  { cx: 228, cy: 116, r: 30, fill: '#ea3943', label: '2' },
];

/** The colour game: the three outcomes as weighted discs, orbiting the committed round. */
const colourScene = (id: string) => (
  <>
    {glow(id, 150, 90, 130, '#a78bfa', 0.5)}

    {/* The orbit the result is drawn from, dashed to read as "still turning". */}
    <circle
      cx="160"
      cy="100"
      r="78"
      fill="none"
      stroke="#ffffff"
      strokeOpacity="0.18"
      strokeWidth="2"
      strokeDasharray="10 12"
    />

    {COLOUR_DISCS.map((disc) => (
      <g key={disc.label}>
        <circle cx={disc.cx} cy={disc.cy + 4} r={disc.r} fill="#000" fillOpacity="0.28" />
        <circle cx={disc.cx} cy={disc.cy} r={disc.r} fill={disc.fill} />
        <circle
          cx={disc.cx}
          cy={disc.cy - disc.r * 0.35}
          r={disc.r * 0.72}
          fill="#fff"
          fillOpacity="0.14"
        />
        <text
          x={disc.cx}
          y={disc.cy + disc.r * 0.34}
          textAnchor="middle"
          fontSize={disc.r * 0.95}
          fontWeight="800"
          fill="#fff"
          fontFamily="system-ui, sans-serif"
        >
          {disc.label}
        </text>
      </g>
    ))}
  </>
);

/** The round length, drawn into the art so the four colour covers are distinguishable. */
const modeBadge = (label: string) => (
  <g transform="translate(160 36)">
    <rect x="-34" y="-15" width="68" height="30" rx="15" fill="#0b0e14" fillOpacity="0.5" />
    <text
      x="0"
      y="6"
      textAnchor="middle"
      fontSize="17"
      fontWeight="800"
      fill="#fff"
      fontFamily="system-ui, sans-serif"
    >
      {label}
    </text>
  </g>
);

const colourCover = (label: string): Cover['scene'] => (id) => (
  <>
    {colourScene(id)}
    {modeBadge(label)}
  </>
);

const COVERS: Record<GameKey, Cover> = {
  'colour-30s': { wash: ['#1d1b4b', '#0f766e'], tagline: 'Thirty-second rounds', scene: colourCover('30s') },
  'colour-1m': { wash: ['#2e1065', '#7c3aed'], tagline: 'One-minute rounds', scene: colourCover('1 min') },
  'colour-3m': { wash: ['#172554', '#4c1d95'], tagline: 'Three-minute rounds', scene: colourCover('3 min') },
  'colour-5m': { wash: ['#312e81', '#9d174d'], tagline: 'Five-minute rounds', scene: colourCover('5 min') },

  skyward: {
    wash: ['#0b1437', '#b45309'],
    tagline: 'Jump off before it falls',
    scene: (id) => (
      <>
        {glow(id, 250, 40, 120, '#fbbf24', 0.5)}

        {/* Night sky above the climb. */}
        {[
          [36, 34, 1.6],
          [72, 58, 1.1],
          [118, 28, 1.9],
          [186, 46, 1.2],
          [268, 86, 1.4],
          [296, 32, 1.7],
        ].map(([cx, cy, r]) => (
          <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={r} fill="#fff" fillOpacity="0.75" />
        ))}

        <linearGradient id={`${id}-trail`} x1="0" y1="1" x2="1" y2="0">
          <stop offset="0%" stopColor="#f97316" stopOpacity="0" />
          <stop offset="45%" stopColor="#fb923c" stopOpacity="0.5" />
          <stop offset="100%" stopColor="#fde68a" stopOpacity="0.95" />
        </linearGradient>

        {/* The climb, with the area under it filled the way the live chart fills it. */}
        <path
          d="M -4 196 C 70 194, 134 170, 176 126 C 212 88, 236 52, 250 26 L 250 200 Z"
          fill={`url(#${id}-trail)`}
          opacity="0.35"
        />
        <path
          d="M -4 196 C 70 194, 134 170, 176 126 C 212 88, 236 52, 250 26"
          fill="none"
          stroke={`url(#${id}-trail)`}
          strokeWidth="7"
          strokeLinecap="round"
        />

        {/* The rocket at the head of the curve. */}
        <g transform="translate(250 26) rotate(38)">
          <ellipse cx="0" cy="16" rx="7" ry="14" fill="#fb923c" opacity="0.8" />
          <path d="M 0 -20 C 10 -6, 11 10, 0 18 C -11 10, -10 -6, 0 -20 Z" fill="#fff" />
          <circle cx="0" cy="-4" r="4.6" fill="#1d4ed8" />
          <path d="M -9 8 L -15 18 L -4 15 Z" fill="#e2e8f0" />
          <path d="M 9 8 L 15 18 L 4 15 Z" fill="#e2e8f0" />
        </g>
      </>
    ),
  },

  dice: {
    wash: ['#0c4a6e', '#1d4ed8'],
    tagline: 'Roll under or over your target',
    scene: (id) => (
      <>
        {glow(id, 120, 70, 120, '#38bdf8', 0.55)}

        <ellipse cx="166" cy="168" rx="92" ry="16" fill="#000" fillOpacity="0.3" />

        {/* Two dice, lit from the top left. */}
        <g transform="translate(96 96) rotate(-14)">
          <rect x="-44" y="-44" width="88" height="88" rx="20" fill="#f8fafc" />
          <rect x="-44" y="-44" width="88" height="88" rx="20" fill={`url(#${id}-face)`} />
          {[
            [-22, -22],
            [22, -22],
            [0, 0],
            [-22, 22],
            [22, 22],
          ].map(([cx, cy]) => (
            <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="7.5" fill="#0f172a" />
          ))}
        </g>

        <g transform="translate(206 118) rotate(12)">
          <rect x="-34" y="-34" width="68" height="68" rx="16" fill="#e2e8f0" />
          <rect x="-34" y="-34" width="68" height="68" rx="16" fill={`url(#${id}-face)`} />
          {[
            [-15, -15],
            [15, 15],
            [0, 0],
          ].map(([cx, cy]) => (
            <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="6" fill="#0f172a" />
          ))}
        </g>

        <linearGradient id={`${id}-face`} x1="0" y1="0" x2="0.6" y2="1">
          <stop offset="0%" stopColor="#fff" stopOpacity="0.9" />
          <stop offset="100%" stopColor="#cbd5e1" stopOpacity="0.85" />
        </linearGradient>
      </>
    ),
  },

  mines: {
    wash: ['#1e293b', '#0f172a'],
    tagline: 'Open tiles, avoid the mines',
    scene: (id) => (
      <>
        {glow(id, 108, 86, 110, '#22d3ee', 0.4)}

        {/* The board, with two tiles already turned over. */}
        {Array.from({ length: 5 }, (_, row) =>
          Array.from({ length: 5 }, (_, column) => {
            const open = (row === 1 && column === 1) || (row === 2 && column === 3);
            return (
              <rect
                key={`${row}-${column}`}
                x={62 + column * 42}
                y={22 + row * 34}
                width="34"
                height="27"
                rx="7"
                fill={open ? 'none' : '#fff'}
                fillOpacity={open ? 0 : 0.1}
                stroke="#fff"
                strokeOpacity="0.16"
                strokeWidth="1.5"
              />
            );
          }),
        )}

        {/* A gem that paid, and the mine that ends a round. */}
        <g transform="translate(121 69)">
          <path d="M -13 -4 L -7 -12 L 7 -12 L 13 -4 L 0 13 Z" fill="#34d399" />
          <path d="M -13 -4 L 13 -4 L 0 13 Z" fill="#6ee7b7" />
        </g>

        <g transform="translate(247 103)">
          <circle cx="0" cy="2" r="15" fill="#0f172a" />
          <circle cx="0" cy="2" r="15" fill="#ef4444" fillOpacity="0.9" />
          <circle cx="-5" cy="-4" r="4.5" fill="#fff" fillOpacity="0.45" />
          <path d="M 4 -12 L 11 -20" stroke="#fbbf24" strokeWidth="3" strokeLinecap="round" />
          <circle cx="12.5" cy="-22" r="3.5" fill="#fde68a" />
        </g>
      </>
    ),
  },

  limbo: {
    wash: ['#4a044e', '#6d28d9'],
    tagline: 'How high will the draw go?',
    scene: (id) => (
      <>
        {glow(id, 214, 62, 120, '#f0abfc', 0.5)}

        {/* The target line the draw has to clear. */}
        <path
          d="M 20 74 H 300"
          stroke="#fff"
          strokeOpacity="0.3"
          strokeWidth="2"
          strokeDasharray="8 10"
        />

        {[
          [40, 158, 26],
          [82, 140, 44],
          [124, 118, 66],
          [166, 132, 52],
          [208, 92, 92],
        ].map(([x, y, height]) => (
          <rect
            key={x}
            x={x}
            y={y}
            width="26"
            height={height}
            rx="7"
            fill="#fff"
            fillOpacity="0.16"
          />
        ))}

        <path
          d="M 44 150 L 94 128 L 136 104 L 178 118 L 222 58"
          fill="none"
          stroke="#fff"
          strokeWidth="7"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M 196 54 H 228 V 86"
          fill="none"
          stroke="#fff"
          strokeWidth="7"
          strokeLinecap="round"
          strokeLinejoin="round"
          transform="rotate(45 222 58)"
        />

        {/* The payout a run like that would have reached. */}
        <g transform="translate(252 44)">
          <rect x="-40" y="-17" width="80" height="34" rx="17" fill="#0b0e14" fillOpacity="0.55" />
          <text
            x="0"
            y="7"
            textAnchor="middle"
            fontSize="19"
            fontWeight="800"
            fill="#fff"
            fontFamily="system-ui, sans-serif"
          >
            12.4×
          </text>
        </g>
      </>
    ),
  },

  plinko: {
    wash: ['#7c2d12', '#f59e0b'],
    tagline: 'Drop a ball and watch it fall',
    scene: (id) => (
      <>
        {glow(id, 160, 54, 120, '#fde68a', 0.45)}

        {/* The peg field. */}
        {Array.from({ length: 5 }, (_, row) =>
          Array.from({ length: row + 2 }, (_, peg) => (
            <circle
              key={`${row}-${peg}`}
              cx={160 + (peg - (row + 1) / 2) * 34}
              cy={36 + row * 24}
              r="4.5"
              fill="#fff"
              fillOpacity="0.5"
            />
          )),
        )}

        {/* The ball, with the path it has already taken. */}
        <path
          d="M 160 16 L 143 40 L 160 64 L 143 88 L 160 112"
          fill="none"
          stroke="#fff"
          strokeOpacity="0.35"
          strokeWidth="2.5"
          strokeDasharray="5 7"
        />
        <circle cx="160" cy="112" r="11" fill="#fde047" />
        <circle cx="156" cy="108" r="4" fill="#fff" fillOpacity="0.65" />

        {/* The buckets it can land in. */}
        {[
          [52, '#0b0e14'],
          [88, '#0b0e14'],
          [124, '#16c784'],
          [160, '#16c784'],
          [196, '#16c784'],
          [232, '#0b0e14'],
          [268, '#0b0e14'],
        ].map(([x, fill]) => (
          <rect
            key={x as number}
            x={(x as number) - 16}
            y="144"
            width="32"
            height="24"
            rx="6"
            fill={fill as string}
            fillOpacity={fill === '#16c784' ? 0.85 : 0.45}
          />
        ))}
      </>
    ),
  },

  keno: {
    wash: ['#064e3b', '#0d9488'],
    tagline: 'Pick numbers, ten of forty are drawn',
    scene: (id) => (
      <>
        {glow(id, 190, 74, 120, '#5eead4', 0.45)}

        {/* The card behind the draw. */}
        {Array.from({ length: 3 }, (_, row) =>
          Array.from({ length: 6 }, (_, column) => (
            <rect
              key={`${row}-${column}`}
              x={40 + column * 28}
              y={30 + row * 26}
              width="22"
              height="22"
              rx="6"
              fill="#fff"
              fillOpacity="0.1"
            />
          )),
        )}

        {/* Drawn balls, the matched one lit. */}
        {[
          { cx: 92, cy: 116, r: 26, label: '4', hit: true },
          { cx: 154, cy: 88, r: 21, label: '19', hit: false },
          { cx: 210, cy: 126, r: 24, label: '31', hit: true },
          { cx: 240, cy: 68, r: 18, label: '7', hit: false },
        ].map((ball) => (
          <g key={ball.label}>
            <circle cx={ball.cx} cy={ball.cy + 4} r={ball.r} fill="#000" fillOpacity="0.25" />
            <circle cx={ball.cx} cy={ball.cy} r={ball.r} fill={ball.hit ? '#34d399' : '#f8fafc'} />
            <circle
              cx={ball.cx - ball.r * 0.3}
              cy={ball.cy - ball.r * 0.35}
              r={ball.r * 0.34}
              fill="#fff"
              fillOpacity="0.5"
            />
            <text
              x={ball.cx}
              y={ball.cy + ball.r * 0.33}
              textAnchor="middle"
              fontSize={ball.r * 0.82}
              fontWeight="800"
              fill={ball.hit ? '#052e20' : '#0f172a'}
              fontFamily="system-ui, sans-serif"
            >
              {ball.label}
            </text>
          </g>
        ))}
      </>
    ),
  },
};

export function gameTagline(game: string): string | null {
  return COVERS[game as GameKey]?.tagline ?? null;
}

/**
 * The artwork panel. `children` sit above the illustration and its scrim, so label text
 * stays readable whatever the scene behind it is doing.
 */
export function GameCover({
  game,
  variant = 'tile',
  className = '',
  children,
}: {
  game: string;
  /** A tile is close to square and crops the sides; a banner shows the scene as drawn. */
  variant?: 'tile' | 'banner';
  className?: string;
  children?: React.ReactNode;
}) {
  const cover = COVERS[game as GameKey];
  // One instance of a game per page, so the slug is a stable, collision-free id.
  const id = `cover-${game}-${variant}`;
  // A tile crops the sides, so the scene is pulled toward the centre. A banner carries a
  // heading over it, so the scene moves right and leaves the left half to the words.
  const fit =
    variant === 'tile'
      ? 'translate(160 86) scale(0.74) translate(-160 -100)'
      : 'translate(214 92) scale(0.84) translate(-160 -100)';

  return (
    <div className={`relative isolate overflow-hidden ${className}`}>
      <svg
        viewBox="0 0 320 200"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden
        className="absolute inset-0 -z-10 h-full w-full"
      >
        <defs>
          <linearGradient id={`${id}-wash`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={cover?.wash[0] ?? '#1e293b'} />
            <stop offset="100%" stopColor={cover?.wash[1] ?? '#0f172a'} />
          </linearGradient>
        </defs>
        <rect width="320" height="200" fill={`url(#${id}-wash)`} />
        <g transform={fit}>{cover?.scene(id)}</g>
      </svg>

      {/* The scrim. A tile reads bottom-up under its label; a banner also darkens the
          left, where the heading sits, so the two never fight for the same pixels. */}
      <div
        className={`absolute inset-0 -z-10 bg-gradient-to-t ${
          variant === 'tile'
            ? 'from-black/90 via-black/45 to-black/5'
            : 'from-black/75 via-black/25 to-black/5'
        }`}
      />
      {variant === 'banner' ? (
        <div className="absolute inset-0 -z-10 bg-gradient-to-r from-black/80 via-black/35 to-transparent" />
      ) : null}
      {children}
    </div>
  );
}

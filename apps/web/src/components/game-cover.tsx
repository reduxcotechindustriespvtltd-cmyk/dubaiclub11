/**
 * Cover art for every game.
 *
 * Illustrated inline SVG rather than image files: the whole set is a few kilobytes, it
 * stays sharp at any tile size, it costs no extra request on a phone connection, and it
 * recolours with the theme. Each scene is drawn in a 320x200 box and cropped to whatever
 * shape it is given, so the same artwork serves a lobby tile and a full-width banner.
 */

import { svgCoord } from '@/lib/format';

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
  | 'keno'
  | 'tower'
  | 'fortune'
  | 'roulette'
  | 'andar-bahar'
  | 'dragon-tiger'
  | 'lucky7'
  | 'desert-gold'
  | 'fruit-blast'
  | 'temple-riches'
  | 'neon-777'
  | 'hilo'
  | 'coinflip'
  | 'jhandi-munda';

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
  { cx: 168, cy: 78, r: 26, fill: '#a855f7', label: '5' },
  { cx: 228, cy: 116, r: 30, fill: '#ea3943', label: '2' },
];

/** The colour game: the three outcomes as weighted discs, orbiting the committed round. */
const colourScene = (id: string) => (
  <>
    {glow(id, 150, 90, 130, '#c084fc', 0.5)}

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

const colourCover =
  (label: string): Cover['scene'] =>
  (id) => (
    <>
      {colourScene(id)}
      {modeBadge(label)}
    </>
  );

const COVERS: Record<GameKey, Cover> = {
  'colour-30s': {
    wash: ['#1d1b4b', '#0f766e'],
    tagline: 'Thirty-second rounds',
    scene: colourCover('30s'),
  },
  'colour-1m': {
    wash: ['#3b0764', '#9333ea'],
    tagline: 'One-minute rounds',
    scene: colourCover('1 min'),
  },
  'colour-3m': {
    wash: ['#172554', '#581c87'],
    tagline: 'Three-minute rounds',
    scene: colourCover('3 min'),
  },
  'colour-5m': {
    wash: ['#312e81', '#9d174d'],
    tagline: 'Five-minute rounds',
    scene: colourCover('5 min'),
  },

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
          <stop offset="0%" stopColor="#fff" />
          <stop offset="100%" stopColor="#e8edf5" />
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
    wash: ['#4a044e', '#7e22ce'],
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

  tower: {
    wash: ['#2e1065', '#b45309'],
    tagline: 'Climb the tower, one row at a time',
    scene: (id) => (
      <>
        {glow(id, 160, 40, 120, '#fbbf24', 0.5)}

        {/* Five rows of three tiles, climbing away from the viewer. The gold tile in
            each row is the step that held; the row above it is still face down. */}
        {Array.from({ length: 5 }, (_, row) => {
          const y = 150 - row * 29;
          const safe = [1, 0, 2, 1, 2][row] as number;
          const climbed = row < 3;
          return (
            <g key={row}>
              {Array.from({ length: 3 }, (_, tile) => (
                <rect
                  key={tile}
                  x={96 + tile * 44}
                  y={y}
                  width="38"
                  height="23"
                  rx="7"
                  fill={climbed && tile === safe ? '#fbbf24' : '#ffffff'}
                  fillOpacity={climbed && tile === safe ? 0.95 : 0.12}
                  stroke="#fff"
                  strokeOpacity="0.2"
                  strokeWidth="1.5"
                />
              ))}
            </g>
          );
        })}

        {/* The dragon's egg waiting at the top of the climb. */}
        <g transform="translate(160 26)">
          <ellipse cx="0" cy="2" rx="13" ry="16" fill="#f8fafc" />
          <ellipse cx="-4" cy="-3" rx="5" ry="6" fill="#fff" fillOpacity="0.8" />
          <path d="M -8 6 L 0 -2 L 8 6" fill="none" stroke="#c2410c" strokeWidth="2.5" />
        </g>
      </>
    ),
  },

  fortune: {
    wash: ['#3b0764', '#b8860f'],
    tagline: 'One spin, and wherever it stops',
    scene: (id) => (
      <>
        {glow(id, 170, 100, 120, '#fde68a', 0.5)}

        <g transform="translate(170 100)">
          <circle r="76" fill="#0b0e14" fillOpacity="0.35" />
          {/* Twelve segments, every third one gold. */}
          {Array.from({ length: 12 }, (_, i) => {
            const start = (i * Math.PI) / 6;
            const end = ((i + 1) * Math.PI) / 6;
            const r = 70;
            return (
              <path
                key={i}
                d={`M 0 0 L ${svgCoord(r * Math.cos(start))} ${svgCoord(
                  r * Math.sin(start),
                )} A ${r} ${r} 0 0 1 ${svgCoord(r * Math.cos(end))} ${svgCoord(
                  r * Math.sin(end),
                )} Z`}
                fill={i % 3 === 0 ? '#fbbf24' : '#ffffff'}
                fillOpacity={i % 3 === 0 ? 0.95 : 0.14}
                stroke="#fff"
                strokeOpacity="0.25"
                strokeWidth="1.5"
              />
            );
          })}
          <circle r="18" fill="#2e1065" stroke="#fbbf24" strokeWidth="3" />
          <circle r="6" fill="#fbbf24" />
        </g>

        {/* The pointer the wheel stops under. */}
        <path d="M 170 10 L 182 34 L 158 34 Z" fill="#f8fafc" />
      </>
    ),
  },

  roulette: {
    wash: ['#14532d', '#312e81'],
    tagline: 'Thirty-seven pockets, one ball',
    scene: (id) => (
      <>
        {glow(id, 150, 80, 130, '#86efac', 0.4)}

        <g transform="translate(164 104)">
          <ellipse cx="0" cy="6" rx="96" ry="54" fill="#000" fillOpacity="0.3" />
          <ellipse cx="0" cy="0" rx="96" ry="54" fill="#0b2e1a" stroke="#d4a017" strokeWidth="4" />
          {/* Alternating pockets around the rim. */}
          {Array.from({ length: 18 }, (_, i) => {
            const angle = (i * Math.PI) / 9;
            return (
              <ellipse
                key={i}
                cx={svgCoord(80 * Math.cos(angle))}
                cy={svgCoord(44 * Math.sin(angle))}
                rx="7"
                ry="5"
                fill={i % 2 === 0 ? '#dc2626' : '#111827'}
              />
            );
          })}
          <ellipse
            cx="0"
            cy="0"
            rx="46"
            ry="26"
            fill="#1f2937"
            stroke="#d4a017"
            strokeWidth="2.5"
          />
          <ellipse cx="0" cy="0" rx="14" ry="8" fill="#d4a017" />
          {/* The ball, caught on the rim. */}
          <circle cx="-62" cy="-28" r="7" fill="#f8fafc" />
          <circle cx="-64" cy="-30" r="2.5" fill="#fff" />
        </g>
      </>
    ),
  },

  'andar-bahar': {
    wash: ['#581c87', '#047857'],
    tagline: 'Which side catches the joker first',
    scene: (id) => (
      <>
        {glow(id, 160, 70, 120, '#a7f3d0', 0.4)}

        {/* The joker, face up in the middle. */}
        <g transform="translate(160 104)">
          <rect x="-28" y="-40" width="56" height="80" rx="9" fill="#f8fafc" />
          <text
            x="0"
            y="-10"
            textAnchor="middle"
            fontSize="26"
            fontWeight="800"
            fill="#b91c1c"
            fontFamily="system-ui, sans-serif"
          >
            A
          </text>
          <path d="M 0 2 C 14 14, 10 30, 0 30 C -10 30, -14 14, 0 2 Z" fill="#b91c1c" />
        </g>

        {/* Two piles either side, Andar first. */}
        {[
          { x: 84, label: 'A', fill: '#fbbf24', rotate: -10 },
          { x: 236, label: 'B', fill: '#34d399', rotate: 10 },
        ].map((side) => (
          <g key={side.label} transform={`translate(${side.x} 108) rotate(${side.rotate})`}>
            <rect x="-26" y="-36" width="52" height="72" rx="8" fill="#0b0e14" fillOpacity="0.4" />
            <rect x="-30" y="-40" width="52" height="72" rx="8" fill="#fff" fillOpacity="0.18" />
            <rect x="-34" y="-44" width="52" height="72" rx="8" fill={side.fill} />
            <text
              x="-8"
              y="-2"
              textAnchor="middle"
              fontSize="27"
              fontWeight="800"
              fill="#2e1065"
              fontFamily="system-ui, sans-serif"
            >
              {side.label}
            </text>
          </g>
        ))}
      </>
    ),
  },

  'dragon-tiger': {
    wash: ['#7f1d1d', '#b45309'],
    tagline: 'Two cards, the higher one takes it',
    scene: (id) => (
      <>
        {glow(id, 160, 76, 130, '#fcd34d', 0.45)}

        {[
          { x: 104, rotate: -8, rank: 'K', colour: '#b91c1c' },
          { x: 216, rotate: 8, rank: '9', colour: '#1d4ed8' },
        ].map((card) => (
          <g key={card.rank} transform={`translate(${card.x} 104) rotate(${card.rotate})`}>
            <rect x="-34" y="-50" width="68" height="100" rx="11" fill="#000" fillOpacity="0.28" />
            <rect x="-37" y="-53" width="68" height="100" rx="11" fill="#f8fafc" />
            <text
              x="-3"
              y="8"
              textAnchor="middle"
              fontSize="42"
              fontWeight="800"
              fill={card.colour}
              fontFamily="system-ui, sans-serif"
            >
              {card.rank}
            </text>
          </g>
        ))}

        {/* The clash between them. */}
        <g transform="translate(160 104)">
          <circle r="22" fill="#0b0e14" fillOpacity="0.6" />
          <text
            x="0"
            y="7"
            textAnchor="middle"
            fontSize="18"
            fontWeight="800"
            fill="#fbbf24"
            fontFamily="system-ui, sans-serif"
          >
            VS
          </text>
        </g>
      </>
    ),
  },

  lucky7: {
    wash: ['#1e3a8a', '#9333ea'],
    tagline: 'Under seven, over seven, or seven',
    scene: (id) => (
      <>
        {glow(id, 120, 70, 120, '#c4b5fd', 0.5)}

        <ellipse cx="150" cy="170" rx="96" ry="15" fill="#000" fillOpacity="0.28" />

        {/* The seven the whole table is arranged around. */}
        <g transform="translate(236 86)">
          <circle r="42" fill="#fbbf24" />
          <circle cy="-10" r="30" fill="#fff" fillOpacity="0.18" />
          <text
            x="0"
            y="17"
            textAnchor="middle"
            fontSize="56"
            fontWeight="800"
            fill="#2e1065"
            fontFamily="system-ui, sans-serif"
          >
            7
          </text>
        </g>

        {/* Two dice, showing a four and a two. */}
        <g transform="translate(78 92) rotate(-12)">
          <rect x="-36" y="-36" width="72" height="72" rx="17" fill="#f8fafc" />
          {[
            [-16, -16],
            [16, -16],
            [-16, 16],
            [16, 16],
          ].map(([cx, cy]) => (
            <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="6.5" fill="#1e1b4b" />
          ))}
        </g>
        <g transform="translate(150 128) rotate(10)">
          <rect x="-28" y="-28" width="56" height="56" rx="13" fill="#e2e8f0" />
          {[
            [-12, -12],
            [12, 12],
          ].map(([cx, cy]) => (
            <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="5.5" fill="#1e1b4b" />
          ))}
        </g>
      </>
    ),
  },

  'desert-gold': {
    wash: ['#78350f', '#f59e0b'],
    tagline: 'Five reels, ten lines, one stake',
    scene: (id) => (
      <>
        {glow(id, 160, 50, 120, '#fef3c7', 0.5)}

        {/* The cabinet window. */}
        <rect x="42" y="38" width="236" height="124" rx="14" fill="#1c1917" fillOpacity="0.55" />
        <rect
          x="42"
          y="38"
          width="236"
          height="124"
          rx="14"
          fill="none"
          stroke="#fcd34d"
          strokeWidth="3"
        />

        {/* Three of the five reels, with the paying line lit. */}
        {[0, 1, 2].map((reel) => (
          <rect
            key={reel}
            x={56 + reel * 76}
            y="50"
            width="68"
            height="100"
            rx="9"
            fill="#fff"
            fillOpacity="0.1"
          />
        ))}

        <path d="M 52 100 H 268" stroke="#fcd34d" strokeOpacity="0.55" strokeWidth="2.5" />

        {[0, 1, 2].map((reel) => (
          <g key={reel} transform={`translate(${90 + reel * 76} 100)`}>
            <circle r="26" fill="#fbbf24" />
            <text
              x="0"
              y="11"
              textAnchor="middle"
              fontSize="33"
              fontWeight="800"
              fill="#7c2d12"
              fontFamily="system-ui, sans-serif"
            >
              7
            </text>
          </g>
        ))}
      </>
    ),
  },

  'fruit-blast': {
    wash: ['#7f1d1d', '#f43f5e'],
    tagline: 'Three reels, five lines, frequent wins',
    scene: (id) => (
      <>
        {glow(id, 160, 54, 118, '#fecdd3', 0.5)}

        {/* A squat three-reel cabinet, wider cells than the five-reel machines. */}
        <rect x="46" y="40" width="228" height="120" rx="14" fill="#450a0a" fillOpacity="0.5" />
        <rect
          x="46"
          y="40"
          width="228"
          height="120"
          rx="14"
          fill="none"
          stroke="#fda4af"
          strokeWidth="3"
        />

        {[0, 1, 2].map((reel) => (
          <rect
            key={reel}
            x={60 + reel * 72}
            y="52"
            width="64"
            height="96"
            rx="10"
            fill="#fff"
            fillOpacity="0.12"
          />
        ))}

        <path d="M 56 100 H 264" stroke="#fda4af" strokeOpacity="0.55" strokeWidth="2.5" />

        {/* A cherry, a melon and a bell: the fruit the cabinet is named for. */}
        <g transform="translate(92 100)">
          <circle cx="-9" cy="7" r="12" fill="#ef4444" />
          <circle cx="11" cy="10" r="10" fill="#dc2626" />
          <path d="M -9 -5 Q 2 -22 13 0" fill="none" stroke="#166534" strokeWidth="3.5" />
        </g>
        <g transform="translate(164 100)">
          <circle r="23" fill="#16a34a" />
          <path d="M -23 0 A 23 23 0 0 0 23 0 Z" fill="#ef4444" />
          {[-12, 0, 12].map((x) => (
            <circle key={x} cx={x} cy="9" r="2.6" fill="#1c1917" />
          ))}
        </g>
        <g transform="translate(236 100)">
          <path d="M -17 10 Q -17 -16 0 -16 Q 17 -16 17 10 Z" fill="#fbbf24" />
          <rect x="-20" y="10" width="40" height="5" rx="2.5" fill="#f59e0b" />
          <circle cy="19" r="4.5" fill="#f59e0b" />
        </g>
      </>
    ),
  },

  'temple-riches': {
    wash: ['#064e3b', '#10b981'],
    tagline: 'Five reels, twenty lines',
    scene: (id) => (
      <>
        {glow(id, 160, 52, 124, '#a7f3d0', 0.5)}

        {/* The temple face behind the reels. */}
        <path d="M 160 22 L 288 74 H 32 Z" fill="#065f46" fillOpacity="0.75" />
        <rect x="34" y="74" width="252" height="96" rx="10" fill="#064e3b" fillOpacity="0.6" />

        {/* Five narrow reels, as the machine actually has. */}
        {[0, 1, 2, 3, 4].map((reel) => (
          <rect
            key={reel}
            x={46 + reel * 46}
            y="84"
            width="38"
            height="76"
            rx="7"
            fill="#fff"
            fillOpacity="0.12"
          />
        ))}

        {/* Several lines lit at once — the point of twenty of them. */}
        <path d="M 42 110 H 278" stroke="#6ee7b7" strokeOpacity="0.6" strokeWidth="2" />
        <path d="M 42 134 H 278" stroke="#6ee7b7" strokeOpacity="0.4" strokeWidth="2" />
        <path
          d="M 42 96 L 160 150 L 278 96"
          stroke="#fcd34d"
          strokeOpacity="0.5"
          strokeWidth="2"
          fill="none"
        />

        {/* A stone idol on the middle reel, and coins either side. */}
        <g transform="translate(160 122)">
          <rect x="-15" y="-22" width="30" height="44" rx="7" fill="#d6d3d1" />
          <circle cy="-9" r="8" fill="#a8a29e" />
          <path d="M -15 6 H 15" stroke="#a8a29e" strokeWidth="3" />
        </g>
        {[69, 251].map((cx) => (
          <g key={cx} transform={`translate(${cx} 122)`}>
            <circle r="15" fill="#fbbf24" />
            <circle r="9" fill="none" stroke="#b45309" strokeWidth="2.5" />
          </g>
        ))}
      </>
    ),
  },

  'neon-777': {
    wash: ['#2e1065', '#ec4899'],
    tagline: 'Rare, and large when it lands',
    scene: (id) => (
      <>
        {glow(id, 160, 70, 130, '#f0abfc', 0.55)}

        {/* A neon-tubed cabinet: double stroke, bright on dark. */}
        <rect x="40" y="34" width="240" height="132" rx="18" fill="#1e1b4b" fillOpacity="0.72" />
        <rect
          x="40"
          y="34"
          width="240"
          height="132"
          rx="18"
          fill="none"
          stroke="#f472b6"
          strokeWidth="3"
        />
        <rect
          x="48"
          y="42"
          width="224"
          height="116"
          rx="13"
          fill="none"
          stroke="#22d3ee"
          strokeOpacity="0.65"
          strokeWidth="2"
        />

        {/* The three sevens the cabinet is named for, in neon. */}
        {[0, 1, 2].map((at) => (
          <g key={at} transform={`translate(${94 + at * 66} 100)`}>
            <circle r="29" fill="#4c1d95" />
            <circle r="29" fill="none" stroke="#22d3ee" strokeOpacity="0.75" strokeWidth="2.5" />
            <text
              x="0"
              y="13"
              textAnchor="middle"
              fontSize="38"
              fontWeight="800"
              fill="#f0abfc"
              fontFamily="system-ui, sans-serif"
            >
              7
            </text>
          </g>
        ))}
      </>
    ),
  },

  hilo: {
    wash: ['#1e1b4b', '#7e22ce'],
    tagline: 'Higher, lower, or dead on',
    scene: (id) => (
      <>
        {glow(id, 108, 62, 118, '#c4b5fd', 0.5)}
        <ellipse cx="160" cy="172" rx="98" ry="14" fill="#000" fillOpacity="0.28" />

        {/* The card already face up. */}
        <g transform="translate(112 96) rotate(-9)">
          <rect x="-40" y="-56" width="80" height="112" rx="10" fill="#f8fafc" />
          <text
            x="-26"
            y="-28"
            fontSize="26"
            fontWeight="800"
            fill="#be123c"
            fontFamily="system-ui, sans-serif"
          >
            7
          </text>
          <text x="-26" y="-6" fontSize="20" fill="#be123c" fontFamily="system-ui, sans-serif">
            &#9830;
          </text>
          <text
            x="0"
            y="22"
            textAnchor="middle"
            fontSize="44"
            fill="#be123c"
            fontFamily="system-ui, sans-serif"
          >
            &#9830;
          </text>
        </g>

        {/* The one still face down, with the call written over it. */}
        <g transform="translate(206 92) rotate(7)">
          <rect x="-40" y="-56" width="80" height="112" rx="10" fill="#4c1d95" />
          <rect
            x="-32"
            y="-48"
            width="64"
            height="96"
            rx="7"
            fill="none"
            stroke="#f0b90b"
            strokeWidth="2"
            strokeOpacity="0.7"
          />
          <path d="M0 -26 L16 -6 L-16 -6 Z" fill="#34d399" />
          <path d="M0 26 L16 6 L-16 6 Z" fill="#fb7185" />
        </g>
      </>
    ),
  },

  coinflip: {
    wash: ['#312e81', '#b45309'],
    tagline: 'Call it, and call it again',
    scene: (id) => (
      <>
        {glow(id, 120, 58, 120, '#fcd34d', 0.55)}
        <ellipse cx="160" cy="174" rx="86" ry="13" fill="#000" fillOpacity="0.3" />

        {/* One coin caught mid-spin, edge on, and two already landed. */}
        <g transform="translate(160 86)">
          <ellipse rx="20" ry="52" fill="#f0b90b" />
          <ellipse rx="9" ry="46" fill="#fde68a" fillOpacity="0.75" />
        </g>
        <g transform="translate(96 128)">
          <ellipse rx="34" ry="12" fill="#b45309" />
          <ellipse cy="-6" rx="34" ry="12" fill="#f0b90b" />
          <ellipse cy="-6" rx="22" ry="7" fill="#fde68a" fillOpacity="0.6" />
        </g>
        <g transform="translate(226 136)">
          <ellipse rx="30" ry="11" fill="#b45309" />
          <ellipse cy="-5" rx="30" ry="11" fill="#f0b90b" />
          <ellipse cy="-5" rx="19" ry="6" fill="#fde68a" fillOpacity="0.6" />
        </g>
      </>
    ),
  },

  'jhandi-munda': {
    wash: ['#134e4a', '#7e22ce'],
    tagline: 'Six dice, six symbols, one call',
    scene: (id) => (
      <>
        {glow(id, 112, 60, 120, '#5eead4', 0.45)}
        <ellipse cx="160" cy="174" rx="104" ry="14" fill="#000" fillOpacity="0.28" />

        {/* Six dice, each showing a different face of the board. */}
        {[
          [84, 72, -14, '#be123c', '\u2665'],
          [160, 60, 6, '#f8fafc', '\u2660'],
          [236, 76, 15, '#be123c', '\u2666'],
          [96, 136, 9, '#f8fafc', '\u2663'],
          [170, 142, -7, '#f0b90b', '\u2691'],
          [242, 134, 12, '#fcd34d', '\u263a'],
        ].map(([x, y, rotate, colour, glyph]) => (
          <g
            key={`${id}-${String(x)}-${String(y)}`}
            transform={`translate(${String(x)} ${String(y)}) rotate(${String(rotate)})`}
          >
            <rect x="-27" y="-27" width="54" height="54" rx="13" fill="#faf5ff" />
            <rect x="-27" y="-27" width="54" height="54" rx="13" fill="#000" fillOpacity="0.06" />
            <text
              x="0"
              y="13"
              textAnchor="middle"
              fontSize="34"
              fill={colour as string}
              fontFamily="system-ui, sans-serif"
            >
              {glyph as string}
            </text>
          </g>
        ))}
      </>
    ),
  },
};

/**
 * Artwork shipped with the site.
 *
 * A picture beats a drawing, so where a game has one it is the default. An operator's
 * upload still wins over it — the lobby and the game screen both pass whatever the
 * catalogue holds, and this is only consulted when that is empty — and a game with
 * neither falls back to the scene drawn above.
 */
const BUNDLED: Partial<Record<GameKey, { tile: string; banner: string }>> = {
  'colour-30s': {
    tile: '/art/games/colour-30s-tile.webp',
    banner: '/art/games/colour-30s-banner.webp',
  },
  'colour-1m': {
    tile: '/art/games/colour-1m-tile.webp',
    banner: '/art/games/colour-1m-banner.webp',
  },
  'colour-3m': {
    tile: '/art/games/colour-3m-tile.webp',
    banner: '/art/games/colour-3m-banner.webp',
  },
  'colour-5m': {
    tile: '/art/games/colour-5m-tile.webp',
    banner: '/art/games/colour-5m-banner.webp',
  },
  skyward: { tile: '/art/games/skyward-tile.webp', banner: '/art/games/skyward-banner.webp' },
  dice: { tile: '/art/games/dice-tile.webp', banner: '/art/games/dice-banner.webp' },
  mines: { tile: '/art/games/mines-tile.webp', banner: '/art/games/mines-banner.webp' },
  limbo: { tile: '/art/games/limbo-tile.webp', banner: '/art/games/limbo-banner.webp' },
  plinko: { tile: '/art/games/plinko-tile.webp', banner: '/art/games/plinko-banner.webp' },
  keno: { tile: '/art/games/keno-tile.webp', banner: '/art/games/keno-banner.webp' },
  tower: { tile: '/art/games/tower-tile.webp', banner: '/art/games/tower-banner.webp' },
  fortune: { tile: '/art/games/fortune-tile.webp', banner: '/art/games/fortune-banner.webp' },
  roulette: { tile: '/art/games/roulette-tile.webp', banner: '/art/games/roulette-banner.webp' },
  'andar-bahar': {
    tile: '/art/games/andar-bahar-tile.webp',
    banner: '/art/games/andar-bahar-banner.webp',
  },
  'dragon-tiger': {
    tile: '/art/games/dragon-tiger-tile.webp',
    banner: '/art/games/dragon-tiger-banner.webp',
  },
  lucky7: { tile: '/art/games/lucky7-tile.webp', banner: '/art/games/lucky7-banner.webp' },
  'desert-gold': {
    tile: '/art/games/desert-gold-tile.webp',
    banner: '/art/games/desert-gold-banner.webp',
  },
  hilo: { tile: '/art/games/hilo-tile.webp', banner: '/art/games/hilo-banner.webp' },
  coinflip: { tile: '/art/games/coinflip-tile.webp', banner: '/art/games/coinflip-banner.webp' },
  'jhandi-munda': {
    tile: '/art/games/jhandi-munda-tile.webp',
    banner: '/art/games/jhandi-munda-banner.webp',
  },
  'fruit-blast': {
    tile: '/art/games/fruit-blast-tile.webp',
    banner: '/art/games/fruit-blast-banner.webp',
  },
  'temple-riches': {
    tile: '/art/games/temple-riches-tile.webp',
    banner: '/art/games/temple-riches-banner.webp',
  },
  'neon-777': { tile: '/art/games/neon-777-tile.webp', banner: '/art/games/neon-777-banner.webp' },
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
  image,
  children,
}: {
  game: string;
  /** A tile is close to square and crops the sides; a banner shows the scene as drawn. */
  variant?: 'tile' | 'banner';
  className?: string;
  /** Artwork an operator uploaded. It replaces the drawn scene, scrim and all. */
  image?: string;
  children?: React.ReactNode;
}) {
  const cover = COVERS[game as GameKey];
  const picture = image ?? BUNDLED[game as GameKey]?.[variant];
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
      {picture ? (
        // The picture sits under the scrim, not over it, so the label keeps the contrast
        // it was designed with whatever artwork is dropped in behind it.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={picture} alt="" className="absolute inset-0 -z-10 h-full w-full object-cover" />
      ) : null}
      <svg
        viewBox="0 0 320 200"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden
        className={`absolute inset-0 -z-10 h-full w-full ${picture ? 'hidden' : ''}`}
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

      {/* The scrim, and only where something is written over the artwork. It exists to
          keep a label readable; with no label it is just a layer dimming a picture that
          was made to be looked at. A tile reads bottom-up under its label; a banner also
          darkens the left, where the heading sits, so the two never fight for the same
          pixels. */}
      {children ? (
        <>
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
        </>
      ) : null}
      {children}
    </div>
  );
}

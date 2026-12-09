'use client';

import { useEffect, useRef, useState } from 'react';

/**
 * The flight.
 *
 * Points come from the same multiplier the page already computes locally, so the chart
 * costs no extra traffic and cannot disagree with the number printed over it. The
 * server's clock still decides every cash-out; nothing here affects a result.
 */
export function CrashChart({
  period,
  multiplier,
  status,
  crashPoint,
}: {
  period: string | undefined;
  multiplier: number;
  status: 'BETTING' | 'RUNNING' | 'CRASHED' | 'SETTLED' | undefined;
  crashPoint: number | null;
}) {
  const [points, setPoints] = useState<Array<[number, number]>>([]);
  const startRef = useRef<number>(0);

  useEffect(() => {
    setPoints([]);
    startRef.current = Date.now();
  }, [period]);

  useEffect(() => {
    if (status !== 'RUNNING') return;
    if (points.length === 0) startRef.current = Date.now();
    const elapsed = (Date.now() - startRef.current) / 1000;
    setPoints((current) => (current.length > 240 ? current : [...current, [elapsed, multiplier]]));
    // `points.length` is read, not depended on: appending must not retrigger the effect.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [multiplier, status]);

  const crashed = status === 'CRASHED' || status === 'SETTLED';
  const running = status === 'RUNNING';
  const shown = crashed ? (crashPoint ?? multiplier) : multiplier;

  // The window grows with the flight, so the curve always fills the panel.
  const spanX = Math.max(6, points.at(-1)?.[0] ?? 0);
  const spanY = Math.max(2, shown);
  const at = ([t, m]: [number, number]): [number, number] => [
    (t / spanX) * 100,
    100 - ((m - 1) / (spanY - 1)) * 88 - 6,
  ];

  const path = points
    .map(
      (point, index) =>
        `${index === 0 ? 'M' : 'L'} ${at(point)
          .map((n) => n.toFixed(2))
          .join(' ')}`,
    )
    .join(' ');
  const [tipX, tipY] = points.length > 0 ? at(points.at(-1) as [number, number]) : [0, 94];

  // The rocket points along the curve, so the climb has a direction.
  const previous = points.length > 4 ? at(points.at(-5) as [number, number]) : [0, 94];
  const angle = (Math.atan2(tipY - previous[1], tipX - previous[0]) * 180) / Math.PI;

  const stroke = crashed ? '#ea3943' : '#16c784';

  return (
    <div
      className={`relative h-64 overflow-hidden rounded-xl border transition-colors ${
        crashed ? 'border-game-red/50 bg-game-red/10' : 'border-line bg-surface-raised'
      } ${crashed ? 'animate-shake' : ''}`}
    >
      {/* The sky behind the climb. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-indigo-500/10 via-transparent to-transparent"
      />
      {STARS.map((star, index) => (
        <span
          key={index}
          aria-hidden
          className="absolute rounded-full bg-white"
          style={{
            left: `${star[0]}%`,
            top: `${star[1]}%`,
            width: star[2],
            height: star[2],
            opacity: crashed ? 0.15 : 0.45,
          }}
        />
      ))}

      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="absolute inset-0 h-full w-full"
        aria-hidden
      >
        <defs>
          <linearGradient id="crash-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={stroke} stopOpacity="0.4" />
            <stop offset="100%" stopColor={stroke} stopOpacity="0" />
          </linearGradient>
        </defs>

        {[25, 50, 75].map((y) => (
          <line
            key={y}
            x1="0"
            x2="100"
            y1={y}
            y2={y}
            stroke="currentColor"
            className="text-line"
            strokeWidth="0.4"
            vectorEffect="non-scaling-stroke"
          />
        ))}

        {points.length > 1 ? (
          <>
            <path d={`${path} L ${tipX.toFixed(2)} 100 L 0 100 Z`} fill="url(#crash-fill)" />
            <path
              d={path}
              fill="none"
              stroke={stroke}
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
              style={{ filter: `drop-shadow(0 0 6px ${stroke}aa)` }}
            />
          </>
        ) : null}
      </svg>

      {/* The rocket rides the head of the curve, and is what explodes on a bust. */}
      {points.length > 1 ? (
        <span
          aria-hidden
          className="absolute -translate-x-1/2 -translate-y-1/2 transition-transform"
          style={{
            left: `${tipX}%`,
            top: `${tipY}%`,
            transform: `translate(-50%, -50%) rotate(${angle}deg)`,
          }}
        >
          {crashed ? (
            <span className="block h-6 w-6 rounded-full bg-game-red shadow-[0_0_22px_8px_rgba(234,57,67,0.55)]" />
          ) : (
            <svg viewBox="0 0 24 24" className="h-7 w-7 drop-shadow">
              <path
                d="M21 3c-5.5.4-9 2.6-11.4 6L6 8.2 3.4 10.8l3.3 1.6 2.9 2.9 1.6 3.3 2.6-2.6-.8-3.6C16.4 12 18.6 8.5 21 3Z"
                fill="#fff"
              />
              <circle cx="15.6" cy="8.4" r="1.6" fill="#1d4ed8" />
              <path
                d="M6.4 16.2c-1 1-1.3 3.4-1.3 3.4s2.4-.3 3.4-1.3a1.5 1.5 0 0 0-2.1-2.1Z"
                fill="#fb923c"
              />
            </svg>
          )}
        </span>
      ) : null}

      <div className="absolute inset-0 grid place-items-center">
        <div className="text-center">
          <p
            className={`text-[56px] font-extrabold leading-none tabular drop-shadow ${
              crashed ? 'text-game-red' : running ? 'text-game-green' : 'text-ink'
            }`}
          >
            {shown.toFixed(2)}×
          </p>
          <p className="mt-2 text-sm font-semibold text-ink-muted">
            {status === 'BETTING'
              ? 'Place your bet'
              : running
                ? 'In flight'
                : crashed
                  ? 'Crashed'
                  : 'Waiting for the next round'}
          </p>
        </div>
      </div>

      {/* The top of the window, so the curve's height means something. */}
      <span className="absolute left-2.5 top-2.5 rounded bg-black/30 px-1.5 py-0.5 text-[10px] font-bold tabular text-ink-muted">
        {spanY.toFixed(2)}×
      </span>
    </div>
  );
}

/** Fixed positions: a star field that twitches every render would be a distraction. */
const STARS: Array<[number, number, number]> = [
  [8, 18, 2],
  [17, 62, 1.5],
  [26, 30, 2.5],
  [38, 12, 1.5],
  [47, 48, 2],
  [58, 22, 2.5],
  [66, 68, 1.5],
  [74, 34, 2],
  [83, 14, 2.5],
  [91, 52, 1.5],
];

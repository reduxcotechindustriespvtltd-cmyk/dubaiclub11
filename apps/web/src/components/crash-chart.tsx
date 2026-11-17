'use client';

import { useEffect, useRef, useState } from 'react';

/**
 * The flight curve. Points are collected from the same multiplier the page already
 * computes locally, so the chart costs no extra traffic and cannot disagree with the
 * number printed over it. The server's clock still decides every cash-out.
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

  // Each round draws its own curve.
  useEffect(() => {
    setPoints([]);
    startRef.current = Date.now();
  }, [period]);

  useEffect(() => {
    if (status !== 'RUNNING') return;
    if (points.length === 0) startRef.current = Date.now();
    const elapsed = (Date.now() - startRef.current) / 1000;
    setPoints((current) =>
      current.length > 240 ? current : [...current, [elapsed, multiplier]],
    );
    // `points.length` is read, not depended on: appending must not retrigger the effect.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [multiplier, status]);

  const crashed = status === 'CRASHED' || status === 'SETTLED';
  const shown = crashed ? (crashPoint ?? multiplier) : multiplier;
  const spanX = Math.max(6, points.at(-1)?.[0] ?? 0);
  const spanY = Math.max(2, shown);

  const path = points
    .map(([t, m], index) => {
      const x = (t / spanX) * 100;
      const y = 100 - ((m - 1) / (spanY - 1)) * 92 - 4;
      return `${index === 0 ? 'M' : 'L'} ${x.toFixed(2)} ${y.toFixed(2)}`;
    })
    .join(' ');

  const tip = points.at(-1);
  const tipX = tip ? (tip[0] / spanX) * 100 : 0;
  const tipY = tip ? 100 - ((tip[1] - 1) / (spanY - 1)) * 92 - 4 : 96;

  const tone = crashed ? 'text-game-red' : status === 'RUNNING' ? 'text-game-green' : 'text-ink';

  return (
    <div
      className={`relative h-60 overflow-hidden rounded-2xl border border-line transition-colors ${
        crashed ? 'bg-game-red/10' : 'bg-surface-raised'
      }`}
    >
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="absolute inset-0 h-full w-full"
        aria-hidden
      >
        <defs>
          <linearGradient id="crash-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={crashed ? '#ea3943' : '#16c784'} stopOpacity="0.35" />
            <stop offset="100%" stopColor={crashed ? '#ea3943' : '#16c784'} stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Reference lines at a quarter, half and three quarters of the current span. */}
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
              stroke={crashed ? '#ea3943' : '#16c784'}
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
          </>
        ) : null}
      </svg>

      {points.length > 1 && !crashed ? (
        <span
          className="absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-game-green shadow-[0_0_12px_2px_rgba(22,199,132,0.7)]"
          style={{ left: `${tipX}%`, top: `${tipY}%` }}
          aria-hidden
        />
      ) : null}

      <div className="absolute inset-0 grid place-items-center">
        <div className="text-center">
          <p
            key={crashed ? 'final' : 'live'}
            className={`text-6xl font-extrabold tabular drop-shadow ${tone} ${
              crashed ? 'animate-shake' : ''
            }`}
          >
            {shown.toFixed(2)}×
          </p>
          <p className="mt-1 text-sm font-medium text-ink-muted">
            {status === 'BETTING'
              ? 'Place your bet'
              : status === 'RUNNING'
                ? 'In flight'
                : crashed
                  ? 'Crashed'
                  : 'Waiting for the next round'}
          </p>
        </div>
      </div>

      {/* The y axis top, so the curve's height has a readable meaning. */}
      <span className="absolute left-2 top-2 rounded bg-black/25 px-1.5 py-0.5 text-[10px] font-semibold tabular text-ink-muted">
        {spanY.toFixed(2)}×
      </span>
    </div>
  );
}

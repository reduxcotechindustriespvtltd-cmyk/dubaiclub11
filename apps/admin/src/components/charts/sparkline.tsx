'use client';

import { SERIES } from './tokens';

/**
 * The shape of a number over the window, under the number itself. No axes, no labels:
 * it answers "which way is this going" and leaves the value to the tile.
 */
export function Sparkline({
  values,
  colour = SERIES.staked,
  height = 34,
}: {
  values: number[];
  colour?: string;
  height?: number;
}) {
  if (values.length < 2) return <div style={{ height }} />;

  const max = Math.max(...values, 1);
  const min = Math.min(...values, 0);
  const span = max - min || 1;
  const step = 100 / (values.length - 1);

  const points = values.map((value, index) => [
    index * step,
    100 - ((value - min) / span) * 88 - 6,
  ]);
  const line = points
    .map(([x, y], i) => `${i === 0 ? 'M' : 'L'} ${x.toFixed(2)} ${y.toFixed(2)}`)
    .join(' ');
  const area = `${line} L 100 100 L 0 100 Z`;
  const last = points[points.length - 1] as [number, number];

  return (
    <svg
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      aria-hidden
      style={{ width: '100%', height, display: 'block' }}
    >
      <defs>
        <linearGradient id={`spark-${colour.slice(1)}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={colour} stopOpacity="0.3" />
          <stop offset="100%" stopColor={colour} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#spark-${colour.slice(1)})`} />
      <path
        d={line}
        fill="none"
        stroke={colour}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
      <circle cx={last[0]} cy={last[1]} r="3" fill={colour} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

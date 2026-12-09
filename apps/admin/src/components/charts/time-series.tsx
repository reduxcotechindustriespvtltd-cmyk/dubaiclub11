'use client';

import { useRef, useState } from 'react';
import { CHART_INK, Rupees, compact } from './tokens';

export interface Series {
  key: string;
  label: string;
  colour: string;
  values: number[];
}

/**
 * Two measures over the same days, on one axis.
 *
 * One axis is deliberate: Rupees staked and Rupees won are the same unit, so they belong
 * on the same scale and the gap between the lines is the house result, readable directly.
 * A second scale would let that gap mean nothing.
 */
export function TimeSeries({
  labels,
  series,
  height = 260,
  formatValue = Rupees,
}: {
  labels: string[];
  series: Series[];
  height?: number;
  formatValue?: (value: number) => string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const frame = useRef<HTMLDivElement>(null);

  const points = labels.length;
  if (points === 0) {
    return (
      <div style={{ height, display: 'grid', placeItems: 'center', color: CHART_INK.secondary }}>
        Nothing happened in this window.
      </div>
    );
  }

  const max = Math.max(1, ...series.flatMap((one) => one.values));
  // Four gridlines, on a round number above the peak.
  const step = niceStep(max / 4);
  const top = step * 4;
  const x = (index: number) => (points === 1 ? 50 : (index / (points - 1)) * 100);
  const y = (value: number) => 100 - (value / top) * 100;

  return (
    <div>
      <div
        ref={frame}
        style={{ position: 'relative', height, paddingLeft: 44 }}
        onMouseLeave={() => setHover(null)}
        onMouseMove={(event) => {
          const box = frame.current?.getBoundingClientRect();
          if (!box) return;
          const ratio = (event.clientX - box.left) / box.width;
          setHover(Math.max(0, Math.min(points - 1, Math.round(ratio * (points - 1)))));
        }}
      >
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          style={{
            position: 'absolute',
            left: 44,
            right: 0,
            top: 0,
            bottom: 0,
            width: 'calc(100% - 44px)',
            height: '100%',
          }}
          aria-hidden
        >
          {[0, 1, 2, 3, 4].map((line) => (
            <line
              key={line}
              x1="0"
              x2="100"
              y1={line * 25}
              y2={line * 25}
              stroke={CHART_INK.grid}
              strokeWidth="1"
              vectorEffect="non-scaling-stroke"
            />
          ))}

          {series.map((one) => (
            <g key={one.key}>
              <path
                d={`${path(one.values, x, y)} L 100 100 L 0 100 Z`}
                fill={one.colour}
                opacity="0.12"
              />
              <path
                d={path(one.values, x, y)}
                fill="none"
                stroke={one.colour}
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
              />
            </g>
          ))}

          {hover !== null ? (
            <line
              x1={x(hover)}
              x2={x(hover)}
              y1="0"
              y2="100"
              stroke={CHART_INK.secondary}
              strokeWidth="1"
              vectorEffect="non-scaling-stroke"
            />
          ) : null}
        </svg>

        {/* Markers sit outside the stretched SVG so they stay round. */}
        {hover !== null
          ? series.map((one) => (
              <span
                key={one.key}
                style={{
                  position: 'absolute',
                  left: `calc(44px + ${x(hover)}% * (100% - 44px) / 100%)`,
                  top: `${y(one.values[hover] ?? 0)}%`,
                  width: 9,
                  height: 9,
                  marginLeft: -4.5,
                  marginTop: -4.5,
                  borderRadius: '50%',
                  background: one.colour,
                  boxShadow: `0 0 0 2px ${CHART_INK.surface}`,
                }}
              />
            ))
          : null}

        <div
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            bottom: 0,
            width: 40,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            alignItems: 'flex-end',
            pointerEvents: 'none',
            fontSize: 11,
            color: CHART_INK.muted,
          }}
        >
          {[4, 3, 2, 1, 0].map((line) => (
            <span key={line} style={{ transform: 'translateY(-50%)' }}>
              {compact(step * line)}
            </span>
          ))}
        </div>

        {hover !== null ? (
          <div
            style={{
              position: 'absolute',
              left: `calc(44px + ${x(hover)}% * (100% - 44px) / 100%)`,
              top: 0,
              transform: `translateX(${x(hover) > 60 ? '-105%' : '8px'})`,
              // A white card with a shadow, now that the ink inside it is dark. It
              // used to be a near-black panel, which with dark text on it would have
              // been a tooltip you cannot read.
              background: '#ffffff',
              border: '1px solid rgba(0,0,0,0.10)',
              boxShadow: '0 4px 16px rgba(0,0,0,0.12)',
              borderRadius: 8,
              padding: '8px 10px',
              pointerEvents: 'none',
              whiteSpace: 'nowrap',
              fontSize: 12,
            }}
          >
            <div style={{ color: CHART_INK.secondary, marginBottom: 4 }}>{labels[hover]}</div>
            {series.map((one) => (
              <div key={one.key} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <span
                  style={{
                    width: 8,
                    height: 8,
                    borderRadius: 2,
                    background: one.colour,
                    flexShrink: 0,
                  }}
                />
                <span style={{ color: CHART_INK.secondary }}>{one.label}</span>
                <strong style={{ marginLeft: 'auto', color: CHART_INK.primary }}>
                  {formatValue(one.values[hover] ?? 0)}
                </strong>
              </div>
            ))}
          </div>
        ) : null}
      </div>

      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          marginTop: 8,
          marginLeft: 44,
          fontSize: 11,
          color: CHART_INK.muted,
        }}
      >
        <span>{labels[0]}</span>
        {labels.length > 2 ? <span>{labels[Math.floor(labels.length / 2)]}</span> : null}
        <span>{labels[labels.length - 1]}</span>
      </div>

      {/* Identity is never colour alone: the legend names every series. */}
      <div style={{ display: 'flex', gap: 16, marginTop: 10, fontSize: 12 }}>
        {series.map((one) => (
          <span key={one.key} style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <span style={{ width: 10, height: 10, borderRadius: 3, background: one.colour }} />
            <span style={{ color: CHART_INK.secondary }}>{one.label}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

function path(values: number[], x: (i: number) => number, y: (v: number) => number): string {
  return values
    .map(
      (value, index) => `${index === 0 ? 'M' : 'L'} ${x(index).toFixed(2)} ${y(value).toFixed(2)}`,
    )
    .join(' ');
}

/** Rounds an axis step up to something a person would have chosen. */
function niceStep(raw: number): number {
  if (raw <= 0) return 1;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const normalised = raw / magnitude;
  const snapped = normalised <= 1 ? 1 : normalised <= 2 ? 2 : normalised <= 5 ? 5 : 10;
  return snapped * magnitude;
}

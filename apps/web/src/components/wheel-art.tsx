/**
 * The invite wheel.
 *
 * Drawn rather than shipped as an image, for three reasons: it has to turn to a segment
 * the server chose, the labels are the prizes an operator configured rather than numbers
 * baked into a picture, and a wheel of any segment count has to come out right.
 */

import { svgCoord } from '@/lib/format';

const BULBS = 24;

export function WheelArt({
  segments,
  rotation,
  spinning,
  spinsAvailable,
  onSpin,
  size = 310,
}: {
  segments: Array<{ Rupees: number; label: string }>;
  rotation: number;
  spinning: boolean;
  spinsAvailable: number;
  onSpin?: () => void;
  size?: number;
}) {
  const count = Math.max(segments.length, 1);
  const slice = 360 / count;

  return (
    <div className="relative mx-auto" style={{ width: size, height: size * 1.12 }}>
      {/* The stand, behind everything. */}
      <svg viewBox="0 0 200 224" aria-hidden className="absolute inset-0 h-full w-full">
        <defs>
          <linearGradient id="stand" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#e23b32" />
            <stop offset="100%" stopColor="#a81f1a" />
          </linearGradient>
        </defs>
        <path d="M58 182 H142 L156 220 H44 Z" fill="url(#stand)" />
        <ellipse cx="100" cy="182" rx="42" ry="7" fill="#c62b24" />
      </svg>

      <div className="absolute left-0 top-0" style={{ width: size, height: size }}>
        <svg
          viewBox="0 0 200 200"
          aria-hidden
          className="absolute inset-0 h-full w-full"
          style={{
            transform: `rotate(${rotation}deg)`,
            // Fast away, long settle — a wheel that stops dead reads as a coin flip.
            transition: spinning ? 'transform 4s cubic-bezier(0.15, 0.85, 0.2, 1)' : 'none',
          }}
        >
          <defs>
            {/* Gold is a gradient across the ring, not a flat fill: that is what makes
                it read as metal rather than as a yellow circle. */}
            <linearGradient id="gold-rim" x1="0.1" y1="0" x2="0.9" y2="1">
              <stop offset="0%" stopColor="#fff3b0" />
              <stop offset="22%" stopColor="#f7c948" />
              <stop offset="50%" stopColor="#e09b14" />
              <stop offset="78%" stopColor="#f7c948" />
              <stop offset="100%" stopColor="#c57f0b" />
            </linearGradient>
            <linearGradient id="red-band" x1="0" y1="0" x2="0.6" y2="1">
              <stop offset="0%" stopColor="#f04b42" />
              <stop offset="100%" stopColor="#c21f18" />
            </linearGradient>
            <linearGradient id="wedge-pale" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="100%" stopColor="#f3f4f6" />
            </linearGradient>
            <linearGradient id="wedge-gold" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#ffe066" />
              <stop offset="100%" stopColor="#f6c026" />
            </linearGradient>
            <radialGradient id="bulb">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="60%" stopColor="#fff4c2" />
              <stop offset="100%" stopColor="#f6d365" />
            </radialGradient>
            <linearGradient id="coin-face" x1="0.2" y1="0" x2="0.8" y2="1">
              <stop offset="0%" stopColor="#ffe9a0" />
              <stop offset="45%" stopColor="#f6c026" />
              <stop offset="100%" stopColor="#d99407" />
            </linearGradient>
          </defs>

          <circle cx="100" cy="100" r="99" fill="url(#gold-rim)" />
          <circle cx="100" cy="100" r="92" fill="url(#red-band)" />

          {Array.from({ length: BULBS }, (_, index) => {
            const angle = (index / BULBS) * Math.PI * 2;
            return (
              <circle
                key={index}
                cx={svgCoord(100 + Math.cos(angle) * 86)}
                cy={svgCoord(100 + Math.sin(angle) * 86)}
                r="3.4"
                fill="url(#bulb)"
              />
            );
          })}

          <circle cx="100" cy="100" r="79" fill="url(#gold-rim)" />
          <circle cx="100" cy="100" r="75" fill="#ffffff" />

          {segments.map((segment, index) => {
            const from = index * slice - 90;
            const mid = from + slice / 2;
            // The amount sits out near the rim with the Rupees below it: a prize wheel is
            // read value first, then what it pays in.
            const label = polar(100, 100, 57, mid);
            const Rupees = polar(100, 100, 38, mid);
            return (
              <g key={index}>
                <path
                  d={wedge(100, 100, 75, from, from + slice)}
                  fill={index % 2 ? 'url(#wedge-gold)' : 'url(#wedge-pale)'}
                />
                <text
                  x={label.x}
                  y={label.y}
                  textAnchor="middle"
                  dominantBaseline="middle"
                  fontSize="10.5"
                  fontWeight="800"
                  letterSpacing="-0.2"
                  fill="#b3201a"
                  fontFamily="system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"
                  transform={`rotate(${mid + 90} ${label.x} ${label.y})`}
                >
                  {segment.label}
                </text>
                <g transform={`translate(${Rupees.x} ${Rupees.y}) rotate(${mid + 90})`}>
                  <Rupeestack tall={segment.Rupees >= 1000} />
                </g>
              </g>
            );
          })}

          {/* A highlight across the top, so the face looks domed rather than flat. */}
          <ellipse cx="100" cy="62" rx="58" ry="26" fill="#ffffff" opacity="0.18" />
        </svg>

        {/* Neither the hub nor the pointer turns with the wheel. The hub is the button:
            pressing the middle of a wheel is what everybody tries first. */}
        <button
          type="button"
          onClick={onSpin}
          disabled={spinning}
          aria-label={
            spinning
              ? 'Spinning'
              : spinsAvailable > 0
                ? `Spin the wheel, ${spinsAvailable} left`
                : 'Spin the wheel'
          }
          className="absolute left-1/2 top-1/2 grid -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full transition-transform active:scale-95 disabled:active:scale-100"
          style={{ width: size * 0.26, height: size * 0.26 }}
        >
          <svg viewBox="0 0 100 100" aria-hidden className="h-full w-full">
            <circle cx="50" cy="50" r="49" fill="url(#gold-rim)" />
            <circle cx="50" cy="50" r="40" fill="url(#red-band)" />
            <circle
              cx="50"
              cy="50"
              r="40"
              fill="none"
              stroke="#ffe9a8"
              strokeWidth="2"
              opacity="0.5"
            />
            <text
              x="50"
              y="49"
              textAnchor="middle"
              fontSize="30"
              fontWeight="800"
              fill="#ffe9a8"
              fontFamily="system-ui, sans-serif"
            >
              X{spinsAvailable}
            </text>
            <text
              x="50"
              y="66"
              textAnchor="middle"
              fontSize="11"
              fontWeight="700"
              fill="#ffd166"
              fontFamily="system-ui, sans-serif"
            >
              FREE SPIN
            </text>
          </svg>
        </button>

        <svg
          viewBox="0 0 40 46"
          aria-hidden
          className="absolute left-1/2 top-0 h-12 w-12 -translate-x-1/2 -translate-y-3"
          style={{ filter: 'drop-shadow(0 3px 4px rgba(0,0,0,0.35))' }}
        >
          <circle cx="20" cy="14" r="13" fill="url(#gold-rim)" />
          <circle cx="20" cy="14" r="10" fill="#d8352c" />
          <path d="M20 45 L11 22 Q20 27 29 22 Z" fill="#d8352c" />
          <circle cx="20" cy="14" r="4.5" fill="#ffe9a8" />
        </svg>
      </div>
    </div>
  );
}

/**
 * The little pile of Rupees under each amount. A bigger prize gets a taller stack, so the
 * wheel reads at a glance without anybody comparing the numbers — and it says Rupees,
 * which is what the prize actually is.
 */
function Rupeestack({ tall }: { tall: boolean }) {
  const rows = tall ? [2.6, 0, -2.6] : [1.4, -1.4];
  const top = rows[rows.length - 1] as number;
  return (
    <g>
      {rows.map((offset, index) => (
        <g key={index}>
          <ellipse cx="0" cy={offset} rx="6.2" ry="2.6" fill="#b8790a" />
          <ellipse cx="0" cy={offset - 0.9} rx="6.2" ry="2.6" fill="url(#coin-face)" />
        </g>
      ))}
      <ellipse cx="-1.8" cy={top - 1.5} rx="2" ry="0.8" fill="#fff6d0" opacity="0.85" />
    </g>
  );
}

function wedge(cx: number, cy: number, r: number, from: number, to: number): string {
  const start = polar(cx, cy, r, from);
  const end = polar(cx, cy, r, to);
  const large = to - from > 180 ? 1 : 0;
  return `M ${cx} ${cy} L ${start.x} ${start.y} A ${r} ${r} 0 ${large} 1 ${end.x} ${end.y} Z`;
}

function polar(cx: number, cy: number, r: number, degrees: number) {
  const radians = (degrees * Math.PI) / 180;
  return { x: svgCoord(cx + r * Math.cos(radians)), y: svgCoord(cy + r * Math.sin(radians)) };
}

/** The small wheel that sits in the navigation bar. */
export function WheelBadge({ className = 'h-9 w-9' }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" aria-hidden className={className}>
      <defs>
        <linearGradient id="badge-gold" x1="0.1" y1="0" x2="0.9" y2="1">
          <stop offset="0%" stopColor="#fff3b0" />
          <stop offset="45%" stopColor="#f3bf2e" />
          <stop offset="100%" stopColor="#c57f0b" />
        </linearGradient>
        <linearGradient id="badge-red" x1="0" y1="0" x2="0.6" y2="1">
          <stop offset="0%" stopColor="#f04b42" />
          <stop offset="100%" stopColor="#c21f18" />
        </linearGradient>
      </defs>
      <circle cx="24" cy="24" r="23" fill="url(#badge-gold)" />
      <circle cx="24" cy="24" r="20" fill="url(#badge-red)" />
      {Array.from({ length: 10 }, (_, index) => {
        const angle = (index / 10) * Math.PI * 2;
        return (
          <circle
            key={index}
            cx={svgCoord(24 + Math.cos(angle) * 17.5)}
            cy={svgCoord(24 + Math.sin(angle) * 17.5)}
            r="1.6"
            fill="#fff4c2"
          />
        );
      })}
      <circle cx="24" cy="24" r="15" fill="url(#badge-gold)" />
      {Array.from({ length: 6 }, (_, index) => {
        const from = index * 60 - 90;
        return (
          <path
            key={index}
            d={wedge(24, 24, 14, from, from + 60)}
            fill={index % 2 ? '#ffffff' : '#ffd84d'}
          />
        );
      })}
      <circle
        cx="24"
        cy="24"
        r="7"
        fill="url(#badge-red)"
        stroke="url(#badge-gold)"
        strokeWidth="1.8"
      />
      <text
        x="24"
        y="27"
        textAnchor="middle"
        fontSize="7.5"
        fontWeight="800"
        fill="#ffe9a8"
        fontFamily="system-ui, sans-serif"
      >
        GO
      </text>
    </svg>
  );
}

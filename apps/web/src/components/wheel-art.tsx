/**
 * The invite wheel.
 *
 * Drawn rather than shipped as an image, for three reasons: it has to turn to a segment
 * the server chose, the labels are the prizes an operator configured rather than numbers
 * baked into a picture, and a wheel of any segment count has to come out right.
 */

const BULBS = 24;

export function WheelArt({
  segments,
  rotation,
  spinning,
  size = 310,
}: {
  segments: Array<{ coins: number; label: string }>;
  rotation: number;
  spinning: boolean;
  size?: number;
}) {
  const count = Math.max(segments.length, 1);
  const slice = 360 / count;

  return (
    <div className="relative mx-auto" style={{ width: size, height: size * 1.12 }}>
      {/* The stand, behind everything. */}
      <svg
        viewBox="0 0 200 224"
        aria-hidden
        className="absolute inset-0 h-full w-full"
      >
        <defs>
          <linearGradient id="stand" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#e23b32" />
            <stop offset="100%" stopColor="#a81f1a" />
          </linearGradient>
        </defs>
        <path d="M58 182 H142 L156 220 H44 Z" fill="url(#stand)" />
        <ellipse cx="100" cy="182" rx="42" ry="7" fill="#c62b24" />
      </svg>

      <div
        className="absolute left-0 top-0"
        style={{ width: size, height: size }}
      >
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
          </defs>

          <circle cx="100" cy="100" r="99" fill="url(#gold-rim)" />
          <circle cx="100" cy="100" r="92" fill="url(#red-band)" />

          {Array.from({ length: BULBS }, (_, index) => {
            const angle = (index / BULBS) * Math.PI * 2;
            return (
              <circle
                key={index}
                cx={100 + Math.cos(angle) * 86}
                cy={100 + Math.sin(angle) * 86}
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
            const label = polar(100, 100, 50, mid);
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
                  fontSize="13"
                  fontWeight="800"
                  fill="#c0271f"
                  fontFamily="system-ui, sans-serif"
                  transform={`rotate(${mid + 90} ${label.x} ${label.y})`}
                >
                  {segment.label}
                </text>
              </g>
            );
          })}

          {/* A highlight across the top, so the face looks domed rather than flat. */}
          <ellipse cx="100" cy="62" rx="58" ry="26" fill="#ffffff" opacity="0.18" />
        </svg>

        {/* Neither the hub nor the pointer turns with the wheel. */}
        <svg viewBox="0 0 200 200" aria-hidden className="absolute inset-0 h-full w-full">
          <circle cx="100" cy="100" r="25" fill="url(#gold-rim)" />
          <circle cx="100" cy="100" r="20" fill="url(#red-band)" />
          <text
            x="100"
            y="98"
            textAnchor="middle"
            fontSize="15"
            fontWeight="800"
            fill="#ffe9a8"
            fontFamily="system-ui, sans-serif"
          >
            SPIN
          </text>
          <text
            x="100"
            y="110"
            textAnchor="middle"
            fontSize="7"
            fontWeight="700"
            fill="#ffd166"
            fontFamily="system-ui, sans-serif"
          >
            TO WIN
          </text>
        </svg>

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

function wedge(cx: number, cy: number, r: number, from: number, to: number): string {
  const start = polar(cx, cy, r, from);
  const end = polar(cx, cy, r, to);
  const large = to - from > 180 ? 1 : 0;
  return `M ${cx} ${cy} L ${start.x} ${start.y} A ${r} ${r} 0 ${large} 1 ${end.x} ${end.y} Z`;
}

function polar(cx: number, cy: number, r: number, degrees: number) {
  const radians = (degrees * Math.PI) / 180;
  return { x: cx + r * Math.cos(radians), y: cy + r * Math.sin(radians) };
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
            cx={24 + Math.cos(angle) * 17.5}
            cy={24 + Math.sin(angle) * 17.5}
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
      <circle cx="24" cy="24" r="7" fill="url(#badge-red)" stroke="url(#badge-gold)" strokeWidth="1.8" />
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

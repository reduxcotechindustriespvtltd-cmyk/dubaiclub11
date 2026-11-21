/**
 * The gift that sits over the sign-in sheet: a wrapped box inside a bright ring, drawn
 * rather than shipped as an image so it stays sharp at any size and costs no request.
 */
export function GiftArt({ className = 'h-36 w-36' }: { className?: string }) {
  return (
    <svg viewBox="0 0 160 160" aria-hidden className={className}>
      <defs>
        <linearGradient id="gift-ring" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#c4b5fd" />
          <stop offset="35%" stopColor="#ffffff" />
          <stop offset="65%" stopColor="#9fd8ff" />
          <stop offset="100%" stopColor="#ffd6a5" />
        </linearGradient>
        <linearGradient id="gift-body" x1="0" y1="0" x2="0.4" y2="1">
          <stop offset="0%" stopColor="#a855f7" />
          <stop offset="100%" stopColor="#7e22ce" />
        </linearGradient>
        <linearGradient id="gift-lid" x1="0" y1="0" x2="0.3" y2="1">
          <stop offset="0%" stopColor="#c084fc" />
          <stop offset="100%" stopColor="#a855f7" />
        </linearGradient>
        <linearGradient id="gift-ribbon" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#fdf4ff" />
          <stop offset="100%" stopColor="#f3e8ff" />
        </linearGradient>
        <filter id="gift-soft" x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation="3" />
        </filter>
      </defs>

      {/* The ring passes behind the box and in front of it, so the box sits inside it. */}
      <ellipse
        cx="80"
        cy="92"
        rx="62"
        ry="24"
        fill="none"
        stroke="url(#gift-ring)"
        strokeWidth="9"
        filter="url(#gift-soft)"
        opacity="0.9"
      />

      <g>
        <rect x="38" y="78" width="84" height="54" rx="9" fill="url(#gift-body)" />
        <rect x="32" y="62" width="96" height="24" rx="8" fill="url(#gift-lid)" />
        <rect x="70" y="62" width="20" height="70" fill="url(#gift-ribbon)" opacity="0.95" />

        {/* The bow. */}
        <path
          d="M80 62c-6-10-18-16-26-10-7 5-3 14 7 16 7 1 14-2 19-6Z"
          fill="url(#gift-ribbon)"
        />
        <path
          d="M80 62c6-10 18-16 26-10 7 5 3 14-7 16-7 1-14-2-19-6Z"
          fill="url(#gift-ribbon)"
        />
        <circle cx="80" cy="61" r="6" fill="#faf5ff" />
      </g>

      {/* The front of the ring, crossing the box. */}
      <path
        d="M18 92a62 24 0 0 0 124 0"
        fill="none"
        stroke="url(#gift-ring)"
        strokeWidth="7"
        strokeLinecap="round"
        opacity="0.75"
      />
    </svg>
  );
}

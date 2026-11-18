'use client';

import { useEffect, useState } from 'react';

/**
 * The coin burst over a win.
 *
 * Twelve spans on CSS transforms rather than a canvas: it costs nothing on a low-end
 * phone, and the reduced-motion rule in globals.css switches it off for anyone who has
 * asked for that. It carries no information — the payout is written on the screen too.
 */
export function WinBurst({ token, big = false }: { token: string | null; big?: boolean }) {
  const [showing, setShowing] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    setShowing(token);
    const timer = setTimeout(() => setShowing(null), big ? 1600 : 1100);
    return () => clearTimeout(timer);
  }, [token, big]);

  if (!showing) return null;

  const count = big ? 18 : 12;

  return (
    <div
      aria-hidden
      className="pointer-events-none fixed inset-x-0 top-1/3 z-40 mx-auto h-0 max-w-screen-sm"
    >
      {Array.from({ length: count }, (_, index) => {
        // Fanned out evenly, with the spread varied so it does not read as a clock face.
        const angle = (index / count) * Math.PI * 2;
        const distance = big ? 150 : 110;
        const x = Math.cos(angle) * distance * (0.65 + ((index % 4) * 0.12));
        const y = Math.sin(angle) * distance * (0.55 + ((index % 3) * 0.15)) - 30;

        return (
          <span
            key={`${showing}-${index}`}
            className="absolute left-1/2 top-0 h-3.5 w-3.5 rounded-full bg-game-gold shadow-[0_0_8px_rgba(240,185,11,0.65)]"
            style={{
              animation: `coin-fly ${big ? 1.5 : 1}s cubic-bezier(0.18, 0.7, 0.3, 1) forwards`,
              // Read by the keyframes below, so every coin takes its own path.
              ['--x' as string]: `${x}px`,
              ['--y' as string]: `${y}px`,
              animationDelay: `${(index % 5) * 30}ms`,
            }}
          />
        );
      })}
      <style>{`
        @keyframes coin-fly {
          0% { transform: translate(-50%, 0) scale(0.4); opacity: 0; }
          25% { opacity: 1; }
          100% { transform: translate(calc(-50% + var(--x)), calc(var(--y) + 90px)) scale(1); opacity: 0; }
        }
      `}</style>
    </div>
  );
}

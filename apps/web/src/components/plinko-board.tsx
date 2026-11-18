'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { GameBoard } from './game-board';

/**
 * The board. Pegs are drawn as a real pyramid and the ball walks the exact path the
 * server returned, so what a player watches is the result being replayed rather than a
 * decorative animation that happens to end in the right place.
 */
export function PlinkoBoard({
  rows,
  table,
  path,
  betId,
  onLanded,
}: {
  rows: number;
  table: readonly number[];
  /** One bounce per row: true steps right. Null while no ball is in play. */
  path: boolean[] | null;
  /** Changes with every bet, including a repeat of the same path. */
  betId: string | null;
  onLanded: () => void;
}) {
  const [step, setStep] = useState<number | null>(null);
  const landedRef = useRef(onLanded);
  landedRef.current = onLanded;

  /**
   * Brings the winning bucket into view. With sixteen rows the rail is wider than any
   * phone, so without this the ball lands on a multiplier the player cannot see.
   */
  const showBucket = useCallback((node: HTMLSpanElement | null) => {
    node?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
  }, []);

  useEffect(() => {
    if (!path || !betId) return;
    setStep(0);
    let current = 0;
    const timer = setInterval(() => {
      current += 1;
      setStep(current);
      if (current >= path.length) {
        clearInterval(timer);
        landedRef.current();
      }
    }, 90);
    return () => clearInterval(timer);
  }, [betId, path]);

  const shown = step ?? 0;
  const rights = path ? path.slice(0, shown).filter(Boolean).length : 0;
  const settled = path !== null && step !== null && step >= path.length;
  const bucket = settled ? rights : null;

  // One lane per peg gap, so pegs and buckets line up on any screen width.
  const lane = 100 / (rows + 1);
  const ballX = 50 + (rights - shown / 2) * lane;
  const ballY = (shown / (rows + 1)) * 100;

  return (
    <GameBoard game="plinko" className="p-3">
      <div className="relative mx-auto w-full" style={{ aspectRatio: '1 / 0.82' }}>
        {Array.from({ length: rows }, (_, row) => (
          <div key={row}>
            {Array.from({ length: row + 1 }, (_, peg) => (
              <span
                key={peg}
                className="absolute h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-ink-muted/50"
                style={{
                  left: `${50 + (peg - row / 2) * lane}%`,
                  top: `${((row + 1) / (rows + 1)) * 100}%`,
                }}
                aria-hidden
              />
            ))}
          </div>
        ))}

        {path ? (
          <span
            className="absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-game-gold shadow-[0_0_10px_2px_rgba(240,185,11,0.6)] transition-all duration-100 ease-linear"
            style={{ left: `${ballX}%`, top: `${ballY}%` }}
            aria-hidden
          />
        ) : null}
      </div>

      <div className="rail mt-2">
        {table.map((value, index) => (
          <span
            key={index}
            ref={bucket === index ? showBucket : undefined}
            className={`shrink-0 rounded px-1.5 py-1 text-[10px] font-bold tabular transition-colors ${
              bucket === index
                ? 'animate-pop bg-game-gold text-black'
                : value >= 1
                  ? 'bg-game-green/15 text-game-green'
                  : 'bg-surface-sunken text-ink-muted'
            }`}
          >
            {value}×
          </span>
        ))}
      </div>
    </GameBoard>
  );
}

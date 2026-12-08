'use client';

import { useMemo, useState } from 'react';
import { useAuth } from '@/lib/auth-context';
import { useOriginals } from '@/lib/use-originals';
import { formatRupees } from '@/lib/format';
import { BetAmount } from '@/components/bet-amount';
import { GameBoard } from '@/components/game-board';
import { GameShell } from '@/components/game-shell';
import { BetPanelSkeleton, Skeleton } from '@/components/skeleton';
import { ActionButton } from '@/components/spinner';
import { WinBurst } from '@/components/win-burst';
import { Outcome, Stat } from '@/components/ui';

const DIFFICULTIES = ['EASY', 'MEDIUM', 'HARD', 'EXPERT', 'MASTER'] as const;
type Difficulty = (typeof DIFFICULTIES)[number];

export default function TowerPage() {
  const { player } = useAuth();
  const { rules, result, error, rulesError, retryRules, busy, play, celebrate } =
    useOriginals('tower');
  const [amount, setAmount] = useState<bigint>(100n);
  const [difficulty, setDifficulty] = useState<Difficulty>('MEDIUM');
  const [path, setPath] = useState<number[]>([]);

  const shape = rules?.shapes[difficulty] ?? null;
  const ladder = rules?.ladders[difficulty] ?? [];
  // Rows are drawn top first, so the climb reads upwards the way it is played.
  const rows = useMemo(
    () => (shape ? Array.from({ length: shape.rows }, (_, i) => shape.rows - 1 - i) : []),
    [shape],
  );

  const settled = result?.params as { difficulty?: string; path?: number[] } | undefined;
  const played = settled?.difficulty === difficulty ? (settled.path ?? null) : null;
  const layout = played ? ((result?.outcome.layout as number[][]) ?? null) : null;
  const cleared = (result?.outcome.cleared as number | undefined) ?? 0;
  const survived = result?.outcome.survived as boolean | undefined;

  const multiplier = path.length > 0 ? (ladder[path.length - 1] ?? 0) : 0;

  function choose(row: number, tile: number) {
    if (busy || !shape) return;
    setPath((current) => {
      // A climb is one tile per row from the bottom up: you can extend it by one row,
      // change the row you are standing on, or step back down.
      if (row === current.length) return [...current, tile];
      if (row === current.length - 1) {
        return current[row] === tile ? current.slice(0, row) : [...current.slice(0, row), tile];
      }
      if (row < current.length) return [...current.slice(0, row), tile];
      return current;
    });
  }

  function tileClass(row: number, tile: number): string {
    if (layout) {
      const safe = (layout[row] as number[] | undefined)?.includes(tile);
      const stepped = played?.[row] === tile;
      if (stepped && !safe) {
        return 'animate-shake bg-game-red text-white ring-2 ring-white/70';
      }
      if (row < cleared && stepped) {
        return 'animate-flip bg-gradient-to-br from-amber-400 to-amber-600 text-amber-950';
      }
      if (row < cleared || (survived ?? false)) {
        return safe ? 'bg-game-green/25 text-ink' : 'bg-game-red/25 text-ink';
      }
      return 'border border-line bg-surface-sunken text-ink-muted';
    }
    if (path[row] === tile) return 'bg-brand text-white ring-1 ring-white/25';
    if (row > path.length) return 'border border-line bg-surface-sunken/60 text-ink-muted';
    return 'border border-line bg-gradient-to-b from-surface-raised to-surface-sunken';
  }

  return (
    <GameShell
      game="tower"
      title="Dragon Tower"
      subtitle="Pick your way up. Every row hides an egg, and the whole tower is set before you start."
    >
      <div className="space-y-4">
        <GameBoard game="tower" className="space-y-1.5 p-3">
          {shape
            ? rows.map((row) => (
                <div key={row} className="flex items-center gap-2">
                  <span className="w-14 shrink-0 text-right text-[11px] font-semibold tabular text-ink-muted">
                    {(ladder[row] ?? 0).toFixed(2)}×
                  </span>
                  <div
                    className="grid flex-1 gap-2"
                    style={{ gridTemplateColumns: `repeat(${shape.tiles}, minmax(0, 1fr))` }}
                  >
                    {Array.from({ length: shape.tiles }, (_, tile) => (
                      <button
                        key={tile}
                        type="button"
                        onClick={() => choose(row, tile)}
                        aria-label={`Row ${row + 1}, tile ${tile + 1}`}
                        className={`h-9 rounded-lg text-sm font-bold transition-colors ${tileClass(row, tile)}`}
                      >
                        {layout
                          ? (layout[row] as number[] | undefined)?.includes(tile)
                            ? '🪙'
                            : '🥚'
                          : ''}
                      </button>
                    ))}
                  </div>
                </div>
              ))
            : // The tower's height and width come from the server, so the placeholder is
              // five rows of three: the shape of the default difficulty, which is what
              // almost always arrives.
              Array.from({ length: 5 }, (_, row) => (
                <div key={row} className="flex items-center gap-2">
                  <Skeleton className="h-4 w-14 rounded" />
                  <div className="grid flex-1 grid-cols-3 gap-2">
                    <Skeleton className="h-9 rounded-lg" />
                    <Skeleton className="h-9 rounded-lg" />
                    <Skeleton className="h-9 rounded-lg" />
                  </div>
                </div>
              ))}
        </GameBoard>

        <div className="segmented">
          {DIFFICULTIES.map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => {
                setDifficulty(value);
                setPath([]);
              }}
              className={`segment capitalize ${difficulty === value ? 'segment-on' : ''}`}
            >
              {value.toLowerCase()}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-3 gap-3">
          <Stat label="Rows chosen" value={`${path.length}/${shape?.rows ?? 0}`} />
          <Stat label="Pays" value={`${multiplier.toFixed(2)}×`} />
          <Stat
            label="To win"
            value={formatRupees(BigInt(Math.floor(Number(amount) * multiplier)))}
          />
        </div>

        {rules ? (
          <BetAmount
            amount={amount}
            onChange={setAmount}
            balance={player?.balance ?? '0'}
            minBet={rules.minBet}
            maxBet={rules.maxBet}
          />
        ) : (
          <BetPanelSkeleton error={rulesError} onRetry={() => void retryRules()} />
        )}

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setPath([])}
            className="btn-secondary px-5 py-3 text-sm text-ink-muted"
          >
            Clear
          </button>
          <ActionButton
            busy={busy}
            disabled={path.length === 0}
            onClick={() => void play({ amount: amount.toString(), difficulty, path })}
            className="btn-primary flex-1 py-3"
          >
            Climb {path.length || ''} for {formatRupees(amount)}
          </ActionButton>
        </div>

        {layout ? (
          <Outcome tone={survived ? 'win' : 'loss'}>
            {survived
              ? `Cleared ${cleared} rows — won ${formatRupees(result?.payout ?? '0')}`
              : `An egg on row ${cleared + 1}`}
          </Outcome>
        ) : null}
        {error ? <p className="text-sm font-semibold text-game-red">{error}</p> : null}
        <WinBurst token={celebrate?.token ?? null} big={celebrate?.big} />
      </div>
    </GameShell>
  );
}

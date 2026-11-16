'use client';

import { useState } from 'react';
import { minesMultiplier } from '@gamezone/game-math';
import { useAuth } from '@/lib/auth-context';
import { useOriginals } from '@/lib/use-originals';
import { formatCoins } from '@/lib/format';
import { BetAmount } from '@/components/bet-amount';
import { GameShell } from '@/components/game-shell';

const TILES = Array.from({ length: 25 }, (_, i) => i);

export default function MinesPage() {
  const { player } = useAuth();
  const { rules, result, error, busy, play } = useOriginals('mines');
  const [amount, setAmount] = useState<bigint>(100n);
  const [mines, setMines] = useState(3);
  const [picked, setPicked] = useState<number[]>([]);

  const maxPicks = 25 - mines;
  const multiplier = picked.length > 0 ? minesMultiplier(mines, picked.length) : 1;

  const layout = result?.outcome.mines as number[] | undefined;
  const survived = result?.outcome.survived as boolean | undefined;
  const hitTile = result?.outcome.hitTile as number | null | undefined;
  const revealedFor = result?.params as { tiles?: number[] } | undefined;

  function toggle(tile: number) {
    if (busy) return;
    setPicked((current) =>
      current.includes(tile)
        ? current.filter((value) => value !== tile)
        : current.length >= maxPicks
          ? current
          : [...current, tile],
    );
  }

  async function reveal() {
    if (picked.length === 0) return;
    await play({ amount: amount.toString(), mines, tiles: picked });
  }

  function tileClass(tile: number): string {
    if (layout?.includes(tile)) return 'bg-game-red text-white';
    if (revealedFor?.tiles?.includes(tile)) return 'bg-game-green text-white';
    if (picked.includes(tile)) return 'bg-game-violet text-white';
    return 'bg-surface-raised';
  }

  return (
    <GameShell
      title="Mines"
      subtitle="Choose the tiles you want to open. The layout is fixed before you pick."
    >
      {!player ? null : (
        <div className="space-y-4">
          <div className="grid grid-cols-5 gap-2">
            {TILES.map((tile) => (
              <button
                key={tile}
                type="button"
                onClick={() => toggle(tile)}
                className={`aspect-square rounded-lg text-lg font-bold transition-colors ${tileClass(tile)}`}
              >
                {layout?.includes(tile) ? '💣' : revealedFor?.tiles?.includes(tile) ? '💎' : ''}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-3 text-sm">
            <label className="rounded-xl bg-surface-raised p-3">
              <span className="text-ink-muted">Mines</span>
              <input
                type="range"
                min={1}
                max={24}
                value={mines}
                onChange={(event) => {
                  setMines(Number(event.target.value));
                  setPicked([]);
                }}
                className="mt-1 w-full accent-game-violet"
              />
              <span className="tabular font-semibold">{mines}</span>
            </label>
            <div className="rounded-xl bg-surface-raised p-3">
              <p className="text-ink-muted">
                {picked.length} tile{picked.length === 1 ? '' : 's'} selected
              </p>
              <p className="text-lg font-semibold tabular">{multiplier.toFixed(2)}×</p>
            </div>
          </div>

          {rules ? (
            <BetAmount
              amount={amount}
              onChange={setAmount}
              balance={player.balance}
              minBet={rules.minBet}
              maxBet={rules.maxBet}
            />
          ) : null}

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setPicked([])}
              className="rounded-full bg-surface-raised px-5 py-3 text-sm font-semibold text-ink-muted"
            >
              Clear
            </button>
            <button
              type="button"
              disabled={busy || picked.length === 0}
              onClick={reveal}
              className="flex-1 rounded-full bg-game-violet py-3 font-semibold text-white disabled:opacity-40"
            >
              Open {picked.length || ''} for {formatCoins(amount)}
            </button>
          </div>

          {result ? (
            <p
              className={`text-center text-sm ${survived ? 'text-game-green' : 'text-game-red'}`}
            >
              {survived
                ? `All clear — won ${formatCoins(result.payout)}`
                : `Hit a mine on tile ${hitTile}`}
            </p>
          ) : null}
          {error ? <p className="text-sm text-game-red">{error}</p> : null}
        </div>
      )}
    </GameShell>
  );
}

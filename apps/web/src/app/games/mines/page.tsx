'use client';

import { useState } from 'react';
import { minesMultiplier } from '@gamezone/game-math';
import { useAuth } from '@/lib/auth-context';
import { useOriginals } from '@/lib/use-originals';
import { formatCoins } from '@/lib/format';
import { BetAmount } from '@/components/bet-amount';
import { GameShell } from '@/components/game-shell';
import { WinBurst } from '@/components/win-burst';
import { Outcome, Stat } from '@/components/ui';

const TILES = Array.from({ length: 25 }, (_, i) => i);

export default function MinesPage() {
  const { player } = useAuth();
  const { rules, result, error, busy, play, celebrate } = useOriginals('mines');
  const [amount, setAmount] = useState<bigint>(100n);
  const [mines, setMines] = useState(3);
  const [picked, setPicked] = useState<number[]>([]);

  const maxPicks = 25 - mines;
  const multiplier = picked.length > 0 ? minesMultiplier(mines, picked.length) : 1;

  const layout = result?.outcome.mines as number[] | undefined;
  const survived = result?.outcome.survived as boolean | undefined;
  const hitTile = result?.outcome.hitTile as number | null | undefined;
  const revealedFor = result?.params as { tiles?: number[] } | undefined;
  const revealed = layout !== undefined;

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
    if (layout?.includes(tile)) {
      return tile === hitTile
        ? 'animate-shake bg-game-red text-white ring-2 ring-white/70'
        : 'animate-flip bg-game-red/80 text-white';
    }
    if (revealedFor?.tiles?.includes(tile)) return 'animate-flip bg-game-green text-white';
    if (picked.includes(tile)) return 'bg-brand text-white';
    return 'border border-line bg-surface-raised hover:bg-surface-sunken';
  }

  return (
    <GameShell
      game="mines"
      title="Mines"
      subtitle="Choose the tiles you want to open. The layout is fixed before you pick."
    >
      <div className="space-y-4">
        <div className="card grid grid-cols-5 gap-2 p-3">
          {TILES.map((tile) => (
            <button
              key={tile}
              type="button"
              onClick={() => toggle(tile)}
              aria-label={`Tile ${tile + 1}`}
              className={`aspect-square rounded-lg text-lg font-bold transition-colors ${tileClass(tile)}`}
            >
              {layout?.includes(tile) ? '💣' : revealedFor?.tiles?.includes(tile) ? '💎' : ''}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-3 gap-3">
          <Stat label="Opened" value={`${picked.length}/${maxPicks}`} />
          <Stat label="Pays" value={`${multiplier.toFixed(2)}×`} />
          <Stat
            label="To win"
            value={formatCoins(BigInt(Math.floor(Number(amount) * multiplier)))}
          />
        </div>

        <label className="card block p-3 text-sm">
          <div className="flex justify-between">
            <span className="text-ink-muted">Mines</span>
            <span className="tabular font-semibold">{mines}</span>
          </div>
          <input
            type="range"
            min={1}
            max={24}
            value={mines}
            onChange={(event) => {
              setMines(Number(event.target.value));
              setPicked([]);
            }}
            className="mt-2 w-full accent-game-violet"
          />
        </label>

        {rules ? (
          <BetAmount
            amount={amount}
            onChange={setAmount}
            balance={player?.balance ?? '0'}
            minBet={rules.minBet}
            maxBet={rules.maxBet}
          />
        ) : null}

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setPicked([])}
            className="btn-secondary px-5 py-3 text-sm text-ink-muted"
          >
            Clear
          </button>
          <button
            type="button"
            disabled={busy || picked.length === 0}
            onClick={() => void reveal()}
            className="btn-primary flex-1 py-3"
          >
            Open {picked.length || ''} for {formatCoins(amount)}
          </button>
        </div>

        {revealed ? (
          <Outcome tone={survived ? 'win' : 'loss'}>
            {survived
              ? `All clear — won ${formatCoins(result?.payout ?? '0')}`
              : `Hit a mine on tile ${hitTile}`}
          </Outcome>
        ) : null}
        {error ? <p className="text-sm font-semibold text-game-red">{error}</p> : null}
        <WinBurst token={celebrate?.token ?? null} big={celebrate?.big} />
      </div>
    </GameShell>
  );
}

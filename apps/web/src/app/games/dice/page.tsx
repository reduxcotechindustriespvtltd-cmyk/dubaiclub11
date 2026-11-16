'use client';

import { useState } from 'react';
import { diceMultiplier, diceWinChance } from '@gamezone/game-math';
import { useAuth } from '@/lib/auth-context';
import { useOriginals } from '@/lib/use-originals';
import { formatCoins } from '@/lib/format';
import { BetAmount } from '@/components/bet-amount';
import { GameShell } from '@/components/game-shell';

export default function DicePage() {
  const { player } = useAuth();
  const { rules, result, error, busy, play } = useOriginals('dice');
  const [amount, setAmount] = useState<bigint>(100n);
  const [target, setTarget] = useState(50);
  const [direction, setDirection] = useState<'OVER' | 'UNDER'>('UNDER');

  // Shown before betting so the price of a choice is never a surprise.
  let chance = 0;
  let multiplier = 0;
  try {
    chance = diceWinChance(target, direction);
    multiplier = diceMultiplier(target, direction);
  } catch {
    // Target out of range; the button stays disabled below.
  }

  const roll = result?.outcome.roll as number | undefined;
  const won = result?.outcome.won as boolean | undefined;

  return (
    <GameShell title="Dice" subtitle="Roll under or over your target. 99% return.">
      {!player ? null : (
        <div className="space-y-4">
          <section className="grid h-32 place-items-center rounded-2xl bg-surface-raised">
            <p
              className={`text-5xl font-bold tabular ${
                won === undefined ? '' : won ? 'text-game-green' : 'text-game-red'
              }`}
            >
              {roll !== undefined ? roll.toFixed(2) : '—'}
            </p>
          </section>

          <div className="flex gap-2">
            {(['UNDER', 'OVER'] as const).map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => setDirection(value)}
                className={`flex-1 rounded-lg py-2 text-sm font-semibold ${
                  direction === value ? 'bg-game-violet text-white' : 'bg-surface-raised text-ink-muted'
                }`}
              >
                Roll {value.toLowerCase()}
              </button>
            ))}
          </div>

          <label className="block text-sm">
            <div className="flex justify-between">
              <span className="text-ink-muted">Target</span>
              <span className="tabular font-semibold">{target.toFixed(2)}</span>
            </div>
            <input
              type="range"
              min={2}
              max={98}
              step={1}
              value={target}
              onChange={(event) => setTarget(Number(event.target.value))}
              className="mt-2 w-full accent-game-violet"
            />
          </label>

          <div className="grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-xl bg-surface-raised p-3">
              <p className="text-ink-muted">Win chance</p>
              <p className="text-lg font-semibold tabular">{chance.toFixed(2)}%</p>
            </div>
            <div className="rounded-xl bg-surface-raised p-3">
              <p className="text-ink-muted">Pays</p>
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

          <button
            type="button"
            disabled={busy || multiplier === 0}
            onClick={() => play({ amount: amount.toString(), target, direction })}
            className="w-full rounded-full bg-game-violet py-3 font-semibold text-white disabled:opacity-40"
          >
            Roll {formatCoins(amount)}
          </button>

          {result ? (
            <p className={`text-center text-sm ${won ? 'text-game-green' : 'text-ink-muted'}`}>
              {won ? `Won ${formatCoins(result.payout)}` : 'No win this time'}
            </p>
          ) : null}
          {error ? <p className="text-sm text-game-red">{error}</p> : null}
        </div>
      )}
    </GameShell>
  );
}

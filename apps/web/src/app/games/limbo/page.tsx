'use client';

import { useState } from 'react';
import { useAuth } from '@/lib/auth-context';
import { useOriginals } from '@/lib/use-originals';
import { formatCoins } from '@/lib/format';
import { BetAmount } from '@/components/bet-amount';
import { GameShell } from '@/components/game-shell';

export default function LimboPage() {
  const { player } = useAuth();
  const { rules, result, error, busy, play } = useOriginals('limbo');
  const [amount, setAmount] = useState<bigint>(100n);
  const [target, setTarget] = useState('2.00');

  const parsed = Number(target);
  const valid = Number.isFinite(parsed) && parsed >= 1.01 && parsed <= 1_000_000;
  const drawn = result?.outcome.result as number | undefined;
  const won = result?.outcome.won as boolean | undefined;

  return (
    <GameShell title="Limbo" subtitle="Pick a multiplier and hope the draw reaches it.">
      {!player ? null : (
        <div className="space-y-4">
          <section className="grid h-32 place-items-center rounded-2xl bg-surface-raised">
            <p
              className={`text-5xl font-bold tabular ${
                won === undefined ? '' : won ? 'text-game-green' : 'text-game-red'
              }`}
            >
              {drawn !== undefined ? `${drawn.toFixed(2)}×` : '—'}
            </p>
          </section>

          <label className="block text-sm">
            <span className="text-ink-muted">Target multiplier</span>
            <input
              value={target}
              inputMode="decimal"
              onChange={(event) => setTarget(event.target.value)}
              className="mt-1 w-full rounded-lg bg-surface-raised px-3 py-2.5 tabular"
            />
          </label>

          <div className="rounded-xl bg-surface-raised p-3 text-sm">
            <div className="flex justify-between">
              <span className="text-ink-muted">Win chance</span>
              <span className="tabular font-semibold">
                {valid ? `${((0.99 / parsed) * 100).toFixed(4)}%` : '—'}
              </span>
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
            disabled={busy || !valid}
            onClick={() => play({ amount: amount.toString(), target: parsed })}
            className="w-full rounded-full bg-game-violet py-3 font-semibold text-white disabled:opacity-40"
          >
            Play {formatCoins(amount)}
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

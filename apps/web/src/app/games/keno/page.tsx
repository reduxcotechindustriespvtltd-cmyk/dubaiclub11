'use client';

import { useState } from 'react';
import { kenoTable, type KenoRisk } from '@gamezone/game-math';
import { useAuth } from '@/lib/auth-context';
import { useOriginals } from '@/lib/use-originals';
import { formatCoins } from '@/lib/format';
import { BetAmount } from '@/components/bet-amount';
import { GameShell } from '@/components/game-shell';

const NUMBERS = Array.from({ length: 40 }, (_, i) => i + 1);
const RISKS: KenoRisk[] = ['LOW', 'CLASSIC', 'MEDIUM', 'HIGH'];

export default function KenoPage() {
  const { player } = useAuth();
  const { rules, result, error, busy, play } = useOriginals('keno');
  const [amount, setAmount] = useState<bigint>(100n);
  const [picks, setPicks] = useState<number[]>([]);
  const [risk, setRisk] = useState<KenoRisk>('CLASSIC');

  const draw = result?.outcome.draw as number[] | undefined;
  const hits = result?.outcome.hits as number | undefined;
  const table = picks.length > 0 ? kenoTable(picks.length, risk) : [];

  function toggle(value: number) {
    setPicks((current) =>
      current.includes(value)
        ? current.filter((pick) => pick !== value)
        : current.length >= 10
          ? current
          : [...current, value],
    );
  }

  function numberClass(value: number): string {
    const drawn = draw?.includes(value);
    const picked = picks.includes(value);
    if (drawn && picked) return 'bg-game-green text-white';
    if (drawn) return 'bg-surface-sunken text-ink ring-1 ring-game-green';
    if (picked) return 'bg-game-violet text-white';
    return 'bg-surface-raised text-ink-muted';
  }

  return (
    <GameShell title="Keno" subtitle="Pick up to 10 numbers. Ten of forty are drawn.">
      {!player ? null : (
        <div className="space-y-4">
          <div className="grid grid-cols-8 gap-1.5">
            {NUMBERS.map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => toggle(value)}
                className={`aspect-square rounded-lg text-xs font-bold ${numberClass(value)}`}
              >
                {value}
              </button>
            ))}
          </div>

          <div className="flex gap-2">
            {RISKS.map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => setRisk(value)}
                className={`flex-1 rounded-lg py-2 text-xs font-semibold capitalize ${
                  risk === value ? 'bg-game-violet text-white' : 'bg-surface-raised text-ink-muted'
                }`}
              >
                {value.toLowerCase()}
              </button>
            ))}
          </div>

          {table.length > 0 ? (
            <div className="flex gap-1 overflow-x-auto rounded-xl bg-surface-raised p-2 text-[10px]">
              {table.map((value, index) =>
                value > 0 ? (
                  <span
                    key={index}
                    className={`shrink-0 rounded px-1.5 py-1 font-semibold tabular ${
                      hits === index ? 'bg-game-green text-white' : 'bg-surface-sunken text-ink-muted'
                    }`}
                  >
                    {index} hits · {value}×
                  </span>
                ) : null,
              )}
            </div>
          ) : null}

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
              onClick={() => setPicks([])}
              className="rounded-full bg-surface-raised px-5 py-3 text-sm font-semibold text-ink-muted"
            >
              Clear
            </button>
            <button
              type="button"
              disabled={busy || picks.length === 0}
              onClick={() => play({ amount: amount.toString(), picks, risk })}
              className="flex-1 rounded-full bg-game-violet py-3 font-semibold text-white disabled:opacity-40"
            >
              Play {formatCoins(amount)}
            </button>
          </div>

          {result ? (
            <p className="text-center text-sm">
              {hits} hit{hits === 1 ? '' : 's'} —{' '}
              <span className={Number(result.payout) > 0 ? 'text-game-green' : 'text-ink-muted'}>
                {formatCoins(result.payout)} coins
              </span>
            </p>
          ) : null}
          {error ? <p className="text-sm text-game-red">{error}</p> : null}
        </div>
      )}
    </GameShell>
  );
}

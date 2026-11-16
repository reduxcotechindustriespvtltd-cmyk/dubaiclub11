'use client';

import { useState } from 'react';
import { plinkoTable, type PlinkoRisk } from '@gamezone/game-math';
import { useAuth } from '@/lib/auth-context';
import { useOriginals } from '@/lib/use-originals';
import { formatCoins } from '@/lib/format';
import { BetAmount } from '@/components/bet-amount';
import { GameShell } from '@/components/game-shell';

const RISKS: PlinkoRisk[] = ['LOW', 'MEDIUM', 'HIGH'];

export default function PlinkoPage() {
  const { player } = useAuth();
  const { rules, result, error, busy, play } = useOriginals('plinko');
  const [amount, setAmount] = useState<bigint>(100n);
  const [rows, setRows] = useState(12);
  const [risk, setRisk] = useState<PlinkoRisk>('MEDIUM');

  const table = plinkoTable(rows, risk);
  const bucket = result?.outcome.bucket as number | undefined;
  const landedHere = (index: number) => bucket === index && result?.params !== undefined;

  return (
    <GameShell title="Plinko" subtitle="Drop a ball and see where it lands.">
      {!player ? null : (
        <div className="space-y-4">
          <section className="rounded-2xl bg-surface-raised p-3">
            <div className="mb-3 flex justify-center gap-1" aria-hidden>
              {Array.from({ length: Math.min(rows, 10) }, (_, row) => (
                <div key={row} className="flex flex-col gap-1">
                  {Array.from({ length: row + 1 }, (_, peg) => (
                    <span key={peg} className="block h-1 w-1 rounded-full bg-ink-muted/40" />
                  ))}
                </div>
              ))}
            </div>
            <div className="flex gap-1 overflow-x-auto">
              {table.map((value, index) => (
                <span
                  key={index}
                  className={`shrink-0 rounded px-1.5 py-1 text-[10px] font-semibold tabular ${
                    landedHere(index)
                      ? 'bg-game-violet text-white'
                      : value >= 1
                        ? 'bg-game-green/20 text-game-green'
                        : 'bg-surface-sunken text-ink-muted'
                  }`}
                >
                  {value}×
                </span>
              ))}
            </div>
          </section>

          <div className="flex gap-2">
            {RISKS.map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => setRisk(value)}
                className={`flex-1 rounded-lg py-2 text-sm font-semibold capitalize ${
                  risk === value ? 'bg-game-violet text-white' : 'bg-surface-raised text-ink-muted'
                }`}
              >
                {value.toLowerCase()}
              </button>
            ))}
          </div>

          <label className="block rounded-xl bg-surface-raised p-3 text-sm">
            <div className="flex justify-between">
              <span className="text-ink-muted">Rows</span>
              <span className="tabular font-semibold">{rows}</span>
            </div>
            <input
              type="range"
              min={8}
              max={16}
              value={rows}
              onChange={(event) => setRows(Number(event.target.value))}
              className="mt-2 w-full accent-game-violet"
            />
          </label>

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
            disabled={busy}
            onClick={() => play({ amount: amount.toString(), rows, risk })}
            className="w-full rounded-full bg-game-violet py-3 font-semibold text-white disabled:opacity-40"
          >
            Drop {formatCoins(amount)}
          </button>

          {result ? (
            <p className="text-center text-sm">
              Landed on {result.multiplier}× —{' '}
              <span
                className={Number(result.payout) >= Number(result.amount) ? 'text-game-green' : 'text-ink-muted'}
              >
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

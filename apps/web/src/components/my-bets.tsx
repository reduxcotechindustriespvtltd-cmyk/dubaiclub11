'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { formatCoins, formatTime } from '@/lib/format';

interface BetRow {
  id: string;
  period: string;
  pick: string;
  amount: string;
  payout: string;
  status: 'PLACED' | 'WON' | 'LOST' | 'REFUNDED';
  result: number | null;
  createdAt: string;
}

export function MyBets({ mode, version }: { mode: string; version: number }) {
  const [bets, setBets] = useState<BetRow[]>([]);

  useEffect(() => {
    void api<BetRow[]>(`/games/colour/bets/mine?mode=${mode}&take=20`)
      .then(setBets)
      .catch(() => setBets([]));
  }, [mode, version]);

  if (bets.length === 0) {
    return <p className="px-4 py-3 text-sm text-ink-muted">You have not bet on this game yet.</p>;
  }

  return (
    <section className="px-4 pt-4">
      <h2 className="mb-2 text-sm font-semibold text-ink-muted">My bets</h2>
      <ul className="divide-y divide-line card">
        {bets.map((bet) => (
          <li key={bet.id} className="flex items-center justify-between gap-3 px-3 py-2.5 text-sm">
            <div className="min-w-0">
              <p className="font-semibold">
                {bet.pick}
                {bet.result !== null ? (
                  <span className="ml-2 font-normal text-ink-muted">drew {bet.result}</span>
                ) : null}
              </p>
              <p className="truncate font-mono text-[10px] text-ink-muted">
                {bet.period} · {formatTime(bet.createdAt)}
              </p>
            </div>
            <div className="shrink-0 text-right tabular">
              <p className="text-ink-muted">-{formatCoins(bet.amount)}</p>
              <p
                className={
                  bet.status === 'WON'
                    ? 'font-semibold text-game-green'
                    : bet.status === 'PLACED'
                      ? 'text-ink-muted'
                      : 'text-ink-muted'
                }
              >
                {bet.status === 'PLACED'
                  ? 'In play'
                  : bet.status === 'WON'
                    ? `+${formatCoins(bet.payout)}`
                    : 'Lost'}
              </p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

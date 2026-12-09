'use client';

import { useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api';
import { formatRupees, formatTime } from '@/lib/format';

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

export function MyBets({
  mode,
  version,
  onSettled,
}: {
  mode: string;
  version: number;
  /** Called once for each bet that has just finished, so the screen can react to it. */
  onSettled?: (bet: {
    id: string;
    status: BetRow['status'];
    amount: string;
    payout: string;
  }) => void;
}) {
  const [bets, setBets] = useState<BetRow[]>([]);
  // Bets already announced, so a refetch does not replay them.
  const announced = useRef(new Set<string>());

  useEffect(() => {
    void api<BetRow[]>(`/games/colour/bets/mine?mode=${mode}&take=20`)
      .then((rows) => {
        setBets(rows);
        for (const bet of rows) {
          if (bet.status === 'PLACED' || announced.current.has(bet.id)) continue;
          announced.current.add(bet.id);
          onSettled?.(bet);
        }
      })
      .catch(() => setBets([]));
    // `onSettled` is a callback the parent redefines each render; depending on it would
    // refetch on every keystroke elsewhere on the page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
              <p className="text-ink-muted">-{formatRupees(bet.amount)}</p>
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
                    ? `+${formatRupees(bet.payout)}`
                    : 'Lost'}
              </p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

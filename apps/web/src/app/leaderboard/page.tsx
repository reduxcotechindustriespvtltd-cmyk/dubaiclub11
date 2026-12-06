'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { formatRupees } from '@/lib/format';

interface Row {
  rank: number;
  username: string;
  displayName: string | null;
  RupeesWon: string;
}

export default function LeaderboardPage() {
  const { player } = useAuth();
  const [window, setWindow] = useState<'daily' | 'weekly'>('daily');
  const [rows, setRows] = useState<Row[]>([]);
  const [mine, setMine] = useState<{ rank: number | null; RupeesWon: string } | null>(null);

  useEffect(() => {
    void api<Row[]>(`/leaderboard/${window}?take=50`)
      .then(setRows)
      .catch(() => setRows([]));
    if (player) {
      void api<{ rank: number | null; RupeesWon: string }>(`/leaderboard/${window}/me`)
        .then(setMine)
        .catch(() => setMine(null));
    }
  }, [window, player]);

  return (
    <div className="px-4 py-4">
      <h1 className="mb-3 text-xl font-bold">Leaderboard</h1>

      <div className="mb-4 flex gap-2">
        {(['daily', 'weekly'] as const).map((value) => (
          <button
            key={value}
            type="button"
            onClick={() => setWindow(value)}
            className={`flex-1 rounded-lg py-2 text-sm font-semibold capitalize ${
              window === value ? 'bg-game-violet text-white' : 'bg-surface-raised text-ink-muted'
            }`}
          >
            {value}
          </button>
        ))}
      </div>

      <p className="mb-3 text-xs text-ink-muted">
        Ranked by Rupees won from play. Bonuses and Withdraw Moneys do not count.
      </p>

      {mine ? (
        <div className="mb-4 flex items-center justify-between card p-3 text-sm">
          <span className="text-ink-muted">
            {mine.rank ? `You are #${mine.rank}` : 'You have not won any Rupees yet'}
          </span>
          <span className="font-semibold tabular">{formatRupees(mine.RupeesWon)}</span>
        </div>
      ) : null}

      <ol className="divide-y divide-line card">
        {rows.map((row) => (
          <li key={row.username} className="flex items-center gap-3 px-3 py-2.5 text-sm">
            <span
              className={`w-7 shrink-0 text-center font-bold tabular ${
                row.rank <= 3 ? 'text-game-violet' : 'text-ink-muted'
              }`}
            >
              {row.rank}
            </span>
            <span className="min-w-0 flex-1 truncate">{row.displayName ?? row.username}</span>
            <span className="shrink-0 font-semibold tabular text-game-green">
              {formatRupees(row.RupeesWon)}
            </span>
          </li>
        ))}
      </ol>
      {rows.length === 0 ? (
        <p className="px-3 py-4 text-sm text-ink-muted">Nobody has won Rupees yet this period.</p>
      ) : null}
    </div>
  );
}

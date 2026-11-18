'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { notFound, useParams } from 'next/navigation';
import { COLOUR_MODE_SLUGS, type ColourModeSlug } from '@gamezone/shared';
import type { ColourPick } from '@gamezone/game-math';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { play as sound } from '@/lib/feedback';
import { formatCountdown } from '@/lib/format';
import { useColourRound, useCountdown } from '@/lib/use-colour-round';
import { BetPanel } from '@/components/bet-panel';
import { ResultChip, ResultStrip, TrendChart } from '@/components/result-strip';
import { MyBets } from '@/components/my-bets';
import { WinBurst } from '@/components/win-burst';

interface Rules {
  minBet: string;
  maxBet: string;
}

export default function ColourGamePage() {
  const params = useParams<{ mode: string }>();
  const mode = params.mode as ColourModeSlug;
  if (!COLOUR_MODE_SLUGS.includes(mode)) notFound();

  const { player, setBalance } = useAuth();
  const { round, history, lastResult, connected } = useColourRound(mode);
  const [rules, setRules] = useState<Rules | null>(null);
  const [betsVersion, setBetsVersion] = useState(0);
  const [celebrate, setCelebrate] = useState<{ token: string; big: boolean } | null>(null);

  useEffect(() => {
    void api<Rules>('/games/colour/rules')
      .then(setRules)
      .catch(() => setRules(null));
  }, []);

  const remaining = useCountdown(round?.locksAt);
  const locked = round?.status !== 'OPEN' || remaining <= 0;
  const closing = !locked && remaining < 10_000;

  const place = useCallback(
    async (pick: ColourPick, amount: bigint) => {
      if (!round) return;
      const result = await api<{ balance: string }>(`/games/colour/${mode}/bet`, {
        method: 'POST',
        body: JSON.stringify({ period: round.period, pick, amount: amount.toString() }),
      });
      setBalance(result.balance);
      setBetsVersion((v) => v + 1);
    },
    [round, mode, setBalance],
  );

  // A settled round means any bet on it now has an outcome worth showing.
  useEffect(() => {
    if (round?.status === 'SETTLED') {
      sound('reveal');
      setBetsVersion((v) => v + 1);
      void api<{ balance: string }>('/wallet')
        .then((w) => setBalance(w.balance))
        .catch(() => undefined);
    }
  }, [round?.status, round?.period, setBalance]);

  const settled = history.filter((r) => r.result !== null) as Array<{
    period: string;
    result: number;
  }>;

  return (
    <div className="pb-6">
      <nav className="rail px-4 py-3">
        {COLOUR_MODE_SLUGS.map((slug) => (
          <Link
            key={slug}
            href={`/games/colour/${slug}`}
            className={`chip ${slug === mode ? 'chip-on' : ''}`}
          >
            {slug}
          </Link>
        ))}
      </nav>

      <section
        className={`mx-4 overflow-hidden rounded-2xl border bg-surface-raised shadow-card transition-colors ${
          closing ? 'border-game-red/60' : 'border-line'
        }`}
      >
        <div className="flex items-start justify-between gap-3 border-b border-line bg-surface-sunken p-4">
          <div className="min-w-0">
            <p className="label-muted">Round</p>
            <p className="truncate font-mono text-sm">{round?.period ?? '—'}</p>
            <span
              className={`mt-2 inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                locked ? 'bg-game-red/15 text-game-red' : 'bg-game-green/15 text-game-green'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  locked ? 'bg-game-red' : 'animate-pulse bg-game-green'
                }`}
              />
              {locked ? 'Closed — revealing' : 'Betting open'}
            </span>
          </div>
          <div className="text-right">
            <p className="label-muted">{locked ? 'Revealing' : 'Closes in'}</p>
            <p
              className={`text-4xl font-extrabold tabular ${
                closing ? 'text-game-red animate-pulse-fast' : ''
              }`}
            >
              {formatCountdown(remaining)}
            </p>
          </div>
        </div>

        <div className="space-y-3 p-4 pt-0">
          <p className="card-sunken break-all p-3 font-mono text-[10px] text-ink-muted">
            <span className="mb-0.5 block font-sans text-xs font-semibold text-ink">
              Committed hash (seed revealed after the round)
            </span>
            {round?.seedHash ?? '—'}
          </p>

          {lastResult ? (
            <div
              data-testid="last-result"
              className="card-sunken flex items-center gap-3 p-3"
            >
              <ResultChip digit={lastResult.result} />
              <div className="min-w-0 text-sm">
                <p className="font-semibold">Last result {lastResult.result}</p>
                <p className="truncate font-mono text-[10px] text-ink-muted">{lastResult.period}</p>
                <Link
                  href={`/verify?period=${lastResult.period}`}
                  className="text-xs font-semibold text-game-violet"
                >
                  Verify this round
                </Link>
              </div>
            </div>
          ) : null}

          {!connected ? (
            <p className="text-xs text-ink-muted">
              Live updates are reconnecting — the round clock above is still accurate.
            </p>
          ) : null}
        </div>
      </section>

      {player && rules ? (
        <BetPanel
          disabled={locked}
          balance={player.balance}
          minBet={rules.minBet}
          maxBet={rules.maxBet}
          onPlace={place}
        />
      ) : (
        <div className="px-4 py-4">
          <div className="skeleton h-48 rounded-xl" />
        </div>
      )}

      <h2 className="px-4 pt-2 label-muted">Recent results</h2>
      <ResultStrip results={settled} />
      <TrendChart results={settled} />

      {player ? (
        <MyBets
          mode={mode}
          version={betsVersion}
          onSettled={(bet) => {
            const won = bet.status === 'WON';
            const big = won && BigInt(bet.payout) >= BigInt(bet.amount) * 5n;
            sound(won ? (big ? 'bigWin' : 'win') : 'lose');
            if (won) setCelebrate({ token: bet.id, big });
          }}
        />
      ) : null}

      <WinBurst token={celebrate?.token ?? null} big={celebrate?.big} />
    </div>
  );
}

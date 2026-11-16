'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { notFound, useParams } from 'next/navigation';
import { COLOUR_MODE_SLUGS, type ColourModeSlug } from '@gamezone/shared';
import type { ColourPick } from '@gamezone/game-math';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { formatCountdown } from '@/lib/format';
import { useColourRound, useCountdown } from '@/lib/use-colour-round';
import { BetPanel } from '@/components/bet-panel';
import { ResultChip, ResultStrip, TrendChart } from '@/components/result-strip';
import { MyBets } from '@/components/my-bets';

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

  useEffect(() => {
    void api<Rules>('/games/colour/rules').then(setRules);
  }, []);

  const remaining = useCountdown(round?.locksAt);
  const locked = round?.status !== 'OPEN' || remaining <= 0;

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
      setBetsVersion((v) => v + 1);
      void api<{ balance: string }>('/wallet').then((w) => setBalance(w.balance));
    }
  }, [round?.status, round?.period, setBalance]);

  return (
    <div className="pb-6">
      <nav className="flex gap-2 overflow-x-auto px-4 py-3">
        {COLOUR_MODE_SLUGS.map((slug) => (
          <Link
            key={slug}
            href={`/games/colour/${slug}`}
            className={`shrink-0 rounded-full px-4 py-1.5 text-sm font-semibold ${
              slug === mode ? 'bg-game-violet text-white' : 'bg-surface-raised text-ink-muted'
            }`}
          >
            {slug}
          </Link>
        ))}
      </nav>

      <section className="mx-4 rounded-2xl bg-surface-raised p-4">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-xs text-ink-muted">Round</p>
            <p className="font-mono text-sm">{round?.period ?? '—'}</p>
          </div>
          <div className="text-right">
            <p className="text-xs text-ink-muted">
              {locked ? 'Closed — revealing' : 'Closes in'}
            </p>
            <p
              className={`text-3xl font-bold tabular ${
                !locked && remaining < 10_000 ? 'text-game-red animate-pulse-fast' : ''
              }`}
            >
              {formatCountdown(remaining)}
            </p>
          </div>
        </div>

        <p className="mt-3 break-all rounded-xl bg-surface-sunken p-3 font-mono text-[10px] text-ink-muted">
          <span className="block text-xs font-sans">
            Committed hash (seed revealed after the round)
          </span>
          {round?.seedHash ?? '—'}
        </p>

        {lastResult ? (
          <div
            data-testid="last-result"
            className="mt-3 flex items-center gap-3 rounded-xl bg-surface-sunken p-3"
          >
            <ResultChip digit={lastResult.result} />
            <div className="min-w-0 text-sm">
              <p className="font-semibold">Last result {lastResult.result}</p>
              <p className="truncate font-mono text-[10px] text-ink-muted">{lastResult.period}</p>
              <Link
                href={`/verify?period=${lastResult.period}`}
                className="text-xs text-ink-muted underline underline-offset-2"
              >
                Verify this round
              </Link>
            </div>
          </div>
        ) : null}

        {!connected ? (
          <p className="mt-2 text-xs text-ink-muted">
            Live updates are reconnecting — the round clock below is still accurate.
          </p>
        ) : null}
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
        <div className="px-4 py-6 text-center">
          <Link
            href="/login"
            className="inline-block rounded-full bg-game-violet px-6 py-2.5 font-semibold text-white"
          >
            Sign in to play
          </Link>
        </div>
      )}

      <h2 className="px-4 pt-2 text-sm font-semibold text-ink-muted">Recent results</h2>
      <ResultStrip results={history.filter((r) => r.result !== null) as Array<{ period: string; result: number }>} />
      <TrendChart results={history.filter((r) => r.result !== null) as Array<{ period: string; result: number }>} />

      {player ? <MyBets mode={mode} version={betsVersion} /> : null}
    </div>
  );
}

'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { formatCoins } from '@/lib/format';
import { useCrashRound } from '@/lib/use-crash-round';
import { BetAmount } from '@/components/bet-amount';

interface Rules {
  minBet: string;
  maxBet: string;
  bettingWindowSeconds: number;
  houseEdge: string;
  commitment: { terminalHash: string; salt: string; roundsRemaining: number } | null;
}

export default function CrashPage() {
  const { player, setBalance } = useAuth();
  const { round, multiplier, history, connected } = useCrashRound();
  const [rules, setRules] = useState<Rules | null>(null);
  const [amount, setAmount] = useState<bigint>(100n);
  const [autoCashOut, setAutoCashOut] = useState('2.00');
  const [myBet, setMyBet] = useState<{ period: string; cashedOutAt: number | null } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void api<Rules>('/games/crash/rules').then(setRules);
  }, []);

  // A bet belongs to one round; clear it when a new one opens.
  useEffect(() => {
    if (round && myBet && myBet.period !== round.period) setMyBet(null);
  }, [round?.period, myBet]);

  const bet = useCallback(async () => {
    if (!round) return;
    setBusy(true);
    setError(null);
    try {
      const result = await api<{ balance: string }>('/games/crash/bet', {
        method: 'POST',
        body: JSON.stringify({
          period: round.period,
          amount: amount.toString(),
          ...(autoCashOut ? { autoCashOut: Number(autoCashOut) } : {}),
        }),
      });
      setBalance(result.balance);
      setMyBet({ period: round.period, cashedOutAt: null });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not place that bet');
    } finally {
      setBusy(false);
    }
  }, [round, amount, autoCashOut, setBalance]);

  const cashOut = useCallback(async () => {
    if (!round) return;
    setBusy(true);
    setError(null);
    try {
      const result = await api<{ multiplier: number }>('/games/crash/cashout', {
        method: 'POST',
        body: JSON.stringify({ period: round.period }),
      });
      setMyBet((current) => (current ? { ...current, cashedOutAt: result.multiplier } : current));
      const wallet = await api<{ balance: string }>('/wallet');
      setBalance(wallet.balance);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not cash out');
    } finally {
      setBusy(false);
    }
  }, [round, setBalance]);

  const crashed = round?.status === 'CRASHED' || round?.status === 'SETTLED';
  const running = round?.status === 'RUNNING';
  const betting = round?.status === 'BETTING';
  const hasBet = myBet?.period === round?.period;

  return (
    <div className="px-4 py-4">
      <header className="mb-3">
        <h1 className="text-xl font-bold">Skyward</h1>
        <p className="text-sm text-ink-muted">
          Cash out before it flies away. {rules?.houseEdge}
        </p>
      </header>

      <section
        className={`mb-4 grid h-56 place-items-center rounded-2xl ${
          crashed ? 'bg-game-red/20' : 'bg-surface-raised'
        }`}
      >
        <div className="text-center">
          <p
            className={`text-6xl font-bold tabular ${
              crashed ? 'text-game-red' : running ? 'text-game-green' : 'text-ink'
            }`}
          >
            {(crashed ? (round?.crashPoint ?? multiplier) : multiplier).toFixed(2)}×
          </p>
          <p className="mt-2 text-sm text-ink-muted">
            {betting
              ? 'Place your bet'
              : running
                ? 'In flight'
                : crashed
                  ? 'Crashed'
                  : 'Waiting for the next round'}
          </p>
          {hasBet && myBet?.cashedOutAt ? (
            <p className="mt-1 text-sm font-semibold text-game-green">
              Cashed out at {myBet.cashedOutAt.toFixed(2)}×
            </p>
          ) : null}
        </div>
      </section>

      <div className="mb-3 flex gap-2 overflow-x-auto">
        {history.map((entry) => (
          <span
            key={entry.period}
            className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold tabular ${
              (entry.crashPoint ?? 0) >= 2
                ? 'bg-game-green/20 text-game-green'
                : 'bg-game-red/20 text-game-red'
            }`}
          >
            {entry.crashPoint?.toFixed(2)}×
          </span>
        ))}
      </div>

      {player && rules ? (
        <section className="space-y-3">
          <BetAmount
            amount={amount}
            onChange={setAmount}
            balance={player.balance}
            minBet={rules.minBet}
            maxBet={rules.maxBet}
          />

          <label className="block text-sm">
            <span className="text-ink-muted">Auto cash-out (optional)</span>
            <input
              value={autoCashOut}
              onChange={(event) => setAutoCashOut(event.target.value)}
              inputMode="decimal"
              className="mt-1 w-full rounded-lg bg-surface-raised px-3 py-2.5 tabular"
            />
          </label>

          {hasBet && running && !myBet?.cashedOutAt ? (
            <button
              type="button"
              onClick={cashOut}
              disabled={busy}
              className="w-full rounded-full bg-game-green py-3 text-lg font-bold text-white disabled:opacity-50"
            >
              Cash out at {multiplier.toFixed(2)}×
            </button>
          ) : (
            <button
              type="button"
              onClick={bet}
              disabled={busy || !betting || hasBet}
              className="w-full rounded-full bg-game-violet py-3 font-semibold text-white disabled:opacity-40"
            >
              {hasBet ? 'Bet placed' : betting ? `Bet ${formatCoins(amount)}` : 'Betting closed'}
            </button>
          )}

          {error ? <p className="text-sm text-game-red">{error}</p> : null}
          {!connected ? (
            <p className="text-xs text-ink-muted">Live updates are reconnecting.</p>
          ) : null}
        </section>
      ) : (
        <div className="py-6 text-center">
          <Link
            href="/login"
            className="inline-block rounded-full bg-game-violet px-6 py-2.5 font-semibold text-white"
          >
            Sign in to play
          </Link>
        </div>
      )}

      {rules?.commitment ? (
        <section className="mt-6 rounded-xl bg-surface-raised p-3 text-xs text-ink-muted">
          <p className="mb-1 font-semibold text-ink">Published before any round was played</p>
          <p className="break-all font-mono">{rules.commitment.terminalHash}</p>
          <p className="mt-1">
            Every future round&apos;s result is already fixed by this hash.{' '}
            {rules.commitment.roundsRemaining.toLocaleString()} rounds remain in the chain.
          </p>
        </section>
      ) : null}
    </div>
  );
}

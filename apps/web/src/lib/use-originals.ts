'use client';

import { useCallback, useEffect, useState } from 'react';
import { api } from './api';
import { play } from './feedback';
import { useAuth } from './auth-context';

export interface OriginalsResult {
  betId: string;
  game: string;
  params: Record<string, unknown>;
  outcome: Record<string, unknown>;
  amount: string;
  multiplier: number;
  payout: string;
  balance: string;
  serverSeedHash: string;
  clientSeed: string;
  nonce: number;
}

export interface OriginalsRules {
  dice: { minBet: string; maxBet: string };
  mines: { minBet: string; maxBet: string; ladders: Record<string, number[]> };
  limbo: { minBet: string; maxBet: string };
  plinko: { minBet: string; maxBet: string; tables: Record<string, Record<string, number[]>> };
  keno: { minBet: string; maxBet: string; tables: Record<string, Record<string, number[]>> };
}

/** Shared plumbing for the single-player games: rules, placing a bet, last result. */
export function useOriginals(game: keyof OriginalsRules) {
  const { setBalance } = useAuth();
  const [rules, setRules] = useState<OriginalsRules | null>(null);
  const [result, setResult] = useState<OriginalsResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  /** Changes on every win, so the celebration knows to run again. */
  const [celebrate, setCelebrate] = useState<{ token: string; big: boolean } | null>(null);

  useEffect(() => {
    // A failed rules fetch must not reject unhandled; the bet button stays disabled.
    void api<OriginalsRules>('/games/originals/rules')
      .then(setRules)
      .catch(() => setRules(null));
  }, []);

  const bet = useCallback(
    async (body: Record<string, unknown>) => {
      setBusy(true);
      setError(null);
      play('bet');
      try {
        const outcome = await api<OriginalsResult>(`/games/originals/${game}`, {
          method: 'POST',
          body: JSON.stringify(body),
        });
        setResult(outcome);
        setBalance(outcome.balance);

        const won = BigInt(outcome.payout) > 0n;
        const big = BigInt(outcome.payout) >= BigInt(outcome.amount) * 5n;
        // Mines and keno reveal over about a second; let the sound land with the reveal.
        const delay = game === 'mines' || game === 'keno' || game === 'plinko' ? 900 : 120;
        setTimeout(() => {
          play(won ? (big ? 'bigWin' : 'win') : 'lose');
          if (won) setCelebrate({ token: outcome.betId, big });
        }, delay);

        return outcome;
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : 'Could not place that bet');
        return null;
      } finally {
        setBusy(false);
      }
    },
    [game, setBalance],
  );

  return { rules: rules?.[game] ?? null, allRules: rules, result, error, busy, play: bet, celebrate };
}

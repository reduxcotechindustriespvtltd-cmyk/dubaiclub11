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

interface Limits {
  minBet: string;
  maxBet: string;
}

export interface TowerShape {
  tiles: number;
  safe: number;
  rows: number;
}

/**
 * One slot cabinet, as the server describes it. Every machine answers in this shape, so
 * one screen can render any of them: the grid, the lines and the paytable all come from
 * here rather than from anything the page assumes about a particular machine.
 */
export interface SlotRules extends Limits {
  name: string;
  reels: number;
  rows: number;
  /** The fewest matching reels, from the left, that pay anything. */
  minMatch: number;
  symbols: string[];
  lines: number[][];
  paytable: number[][];
  returnToPlayer: number;
}

export interface OriginalsRules {
  dice: Limits;
  mines: Limits & { ladders: Record<string, number[]> };
  limbo: Limits;
  plinko: Limits & { tables: Record<string, Record<string, number[]>> };
  keno: Limits & { tables: Record<string, Record<string, number[]>> };
  tower: Limits & {
    shapes: Record<string, TowerShape>;
    ladders: Record<string, number[]>;
  };
  fortune: Limits & {
    segmentCounts: number[];
    tables: Record<string, Record<string, number[]>>;
  };
  roulette: Limits & {
    pockets: number;
    wheel: number[];
    red: number[];
    maxBets: number;
    returnToPlayer: number;
    multipliers: Record<string, number>;
  };
  'andar-bahar': Limits & {
    multipliers: Record<string, number>;
    chances: Record<string, number>;
  };
  'dragon-tiger': Limits & { multipliers: Record<string, number> };
  lucky7: Limits & { multipliers: Record<string, number> };
  'desert-gold': SlotRules;
  'fruit-blast': SlotRules;
  'temple-riches': SlotRules;
  'neon-777': SlotRules;
  /** One row per base rank: a pick with no cards behind it comes back as null. */
  hilo: Limits & {
    ranks: Array<{
      rank: string;
      HIGHER: number | null;
      LOWER: number | null;
      SAME: number;
    }>;
    returnToPlayer: number;
  };
  coinflip: Limits & {
    maxStreak: number;
    multipliers: Record<string, number>;
    returnToPlayer: number;
  };
  'jhandi-munda': Limits & {
    symbols: string[];
    /** Keyed by how many of the six dice matched. */
    multipliers: Record<string, number>;
    returnToPlayer: number;
  };
}

/** How long a game's board takes to show its result, in milliseconds. */
const REVEALS: Partial<Record<keyof OriginalsRules, number>> = {
  mines: 900,
  keno: 900,
  plinko: 900,
  tower: 900,
  fortune: 2_600,
  roulette: 2_600,
  'desert-gold': 1_400,
  'fruit-blast': 1_400,
  'temple-riches': 1_400,
  'neon-777': 1_400,
  'andar-bahar': 1_200,
  'dragon-tiger': 700,
  lucky7: 700,
  hilo: 700,
  coinflip: 900,
  'jhandi-munda': 900,
};

/** How many times the rules are asked for before the screen admits it cannot load. */
const RULES_ATTEMPTS = 3;
/** Doubles each attempt, so three tries span about a second rather than hammering. */
const RULES_BACKOFF_MS = 300;

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Shared plumbing for the single-player games: rules, placing a bet, last result. */
export function useOriginals<Game extends keyof OriginalsRules>(game: Game) {
  const { setBalance } = useAuth();
  const [rules, setRules] = useState<OriginalsRules | null>(null);
  const [rulesError, setRulesError] = useState<string | null>(null);
  const [result, setResult] = useState<OriginalsResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  /** Changes on every win, so the celebration knows to run again. */
  const [celebrate, setCelebrate] = useState<{ token: string; big: boolean } | null>(null);

  /**
   * The rules every screen is drawn from: the stakes a game accepts, its paytable, how
   * many lines a machine has. Until they arrive a game has nothing honest to show.
   *
   * This used to be one attempt with the failure swallowed, which meant a single
   * dropped request — a phone changing networks, an API container restarting mid
   * deploy — left the screen on its loading skeleton for as long as the player cared
   * to wait, with nothing said and nothing to press. So it retries, and if it still
   * cannot load it says so and offers to try again. A game is never allowed to sit
   * there pretending to load.
   */
  const loadRules = useCallback(async (): Promise<void> => {
    setRulesError(null);
    for (let attempt = 0; attempt < RULES_ATTEMPTS; attempt += 1) {
      try {
        setRules(await api<OriginalsRules>('/games/originals/rules'));
        return;
      } catch (cause) {
        // The last failure is the one worth reporting; the earlier ones were retried.
        if (attempt === RULES_ATTEMPTS - 1) {
          setRules(null);
          setRulesError(
            cause instanceof Error ? cause.message : 'Could not load this game right now',
          );
          return;
        }
        await wait(RULES_BACKOFF_MS * 2 ** attempt);
      }
    }
  }, []);

  useEffect(() => {
    void loadRules();
  }, [loadRules]);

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
        // Some games reveal over about a second — a ball falling, reels stopping, a
        // climb up a tower. Let the sound land with the reveal rather than before it.
        const delay = REVEALS[game] ?? 120;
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

  return {
    // This game's rules, already picked out of the set the server sends. The whole
    // set used to be returned alongside it as `allRules`, and having both on offer is
    // what let a screen take the narrowed one and index it by the game a second time
    // — which silently produced undefined and a game that never finished loading.
    // One way in, so there is no wrong one.
    rules: rules?.[game] ?? null,
    result,
    error,
    /** Set only once the retries are exhausted, so a screen can offer a way out. */
    rulesError,
    retryRules: loadRules,
    busy,
    play: bet,
    celebrate,
  };
}

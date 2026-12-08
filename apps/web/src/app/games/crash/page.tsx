'use client';

import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { rtpPercent, useGameMode } from '@/lib/use-game-mode';
import { ModeStrip } from '@/components/mode-badge';
import { play as sound } from '@/lib/feedback';
import { formatRupees } from '@/lib/format';
import { useCrashRound } from '@/lib/use-crash-round';
import { BetAmount } from '@/components/bet-amount';
import { CrashChart } from '@/components/crash-chart';
import { GameCover } from '@/components/game-cover';
import { BetPanelSkeleton, Skeleton } from '@/components/skeleton';
import { ActionButton } from '@/components/spinner';
import { WinBurst } from '@/components/win-burst';
import { Stat } from '@/components/ui';

interface Rules {
  minBet: string;
  maxBet: string;
  bettingWindowSeconds: number;
  /** No round goes past this, so an auto cash-out above it is refused. */
  maxMultiplier?: number;
  houseEdge: string;
  commitment: { terminalHash: string; salt: string; roundsRemaining: number } | null;
}

const AUTO_PRESETS = ['1.50', '2.00', '5.00', '10.00'];

/** Presets the ceiling actually allows, so no button sets a target that cannot win. */
function allowedPresets(max: number | undefined): string[] {
  if (max === undefined) return AUTO_PRESETS;
  return AUTO_PRESETS.filter((preset) => Number(preset) <= max);
}

export default function CrashPage() {
  const { player, setBalance } = useAuth();
  // Crash stamps the mode when a bet is placed, so what is shown here is what the next
  // bet will actually be settled at — not what the player might be on by the time the
  // round ends.
  const {
    config: modeConfig,
    state: modeState,
    refresh: refreshMode,
  } = useGameMode(Boolean(player));
  const { round, multiplier, history, cashOuts, connected, refresh } = useCrashRound();
  const [rules, setRules] = useState<Rules | null>(null);
  const [rulesError, setRulesError] = useState<string | null>(null);
  const [amount, setAmount] = useState<bigint>(100n);
  const [autoCashOut, setAutoCashOut] = useState('2.00');
  const [myBet, setMyBet] = useState<{
    period: string;
    amount: bigint;
    cashedOutAt: number | null;
  } | null>(null);
  /** The settled outcome, read back from the server once the round is over. */
  const [settled, setSettled] = useState<{
    period: string;
    status: string;
    amount: string;
    payout: string;
    cashedOutAt: number | null;
  } | null>(null);
  /** The round whose outcome we are still waiting for the server to settle. */
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Same shape as the other games: retried, and if it still will not load the screen
  // says so rather than leaving a skeleton pulsing at somebody indefinitely.
  const retryRules = useCallback(async (): Promise<void> => {
    setRulesError(null);
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        setRules(await api<Rules>('/games/crash/rules'));
        return;
      } catch (cause) {
        if (attempt === 2) {
          setRules(null);
          setRulesError(
            cause instanceof Error ? cause.message : 'Could not load this game right now',
          );
          return;
        }
        await new Promise((resolve) => setTimeout(resolve, 300 * 2 ** attempt));
      }
    }
  }, []);

  useEffect(() => {
    void retryRules();
  }, [retryRules]);

  // A bet belongs to one round; clear the live view when a new one opens. The settled
  // outcome below outlives the round, because the round after it opens within a second.
  useEffect(() => {
    if (round && myBet && myBet.period !== round.period) setMyBet(null);
  }, [round?.period, myBet]);

  /**
   * Reads the outcome back from the server for the round just played.
   *
   * An auto cash-out is settled by the server when the round ends, and the next round
   * opens almost immediately — so neither the socket event nor the current round can be
   * trusted to still describe the bet. Polling the player's own bets is the only honest
   * source, and it is what decides what this screen says happened.
   */
  useEffect(() => {
    if (!pending) return;
    let cancelled = false;

    const read = async () => {
      const mine = await api<
        Array<{
          period: string;
          status: string;
          amount: string;
          payout: string;
          cashedOutAt: number | null;
        }>
      >('/games/crash/bets/mine?take=5').catch(() => []);
      const bet = mine.find((entry) => entry.period === pending);
      if (cancelled || !bet || bet.status === 'PLACED') return;
      // Read the balance back BEFORE clearing `pending`: clearing it tears this effect
      // down, and a cancelled-guarded update after that point would never be applied.
      const wallet = await api<{ balance: string }>('/wallet').catch(() => null);
      if (cancelled) return;
      if (wallet) setBalance(wallet.balance);
      setSettled(bet);
      setPending(null);
      const won = bet.status === 'WON';
      sound(won ? (BigInt(bet.payout) >= BigInt(bet.amount) * 5n ? 'bigWin' : 'win') : 'lose');
    };

    const timer = setInterval(() => void read(), 1_500);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [pending, setBalance]);

  const placeBet = useCallback(async () => {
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
      sound('bet');
      setBalance(result.balance);
      setMyBet({ period: round.period, amount, cashedOutAt: null });
      setSettled(null);
      setPending(round.period);
      // The player count and the pot live on the server; ask it rather than guess.
      refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not place that bet');
    } finally {
      setBusy(false);
    }
    refreshMode();
  }, [round, amount, autoCashOut, setBalance, refresh, refreshMode]);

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

  // A manual cash-out by this player is broadcast too; reflect it the moment it lands.
  useEffect(() => {
    if (!player || !round) return;
    const mine = cashOuts.find(
      (entry) => entry.username === player.username && entry.period === round.period,
    );
    if (!mine) return;
    setMyBet((current) =>
      current && current.period === round.period && current.cashedOutAt === null
        ? { ...current, cashedOutAt: mine.multiplier }
        : current,
    );
  }, [cashOuts, player, round?.period]);

  // The bust is the loudest moment of the round, for everyone watching it.
  useEffect(() => {
    if (round?.status === 'CRASHED') sound('crash');
  }, [round?.status, round?.period]);

  const crashed = round?.status === 'CRASHED' || round?.status === 'SETTLED';
  const running = round?.status === 'RUNNING';
  const betting = round?.status === 'BETTING';
  const hasBet = myBet?.period === round?.period;

  // The auto cash-out is the server's promise; the live figure is what a tap would pay now.
  const live = hasBet && myBet ? (Number(myBet.amount) * multiplier).toFixed(0) : null;

  return (
    <div className="px-4 py-4">
      <GameCover
        game="skyward"
        variant="banner"
        className="mb-4 flex h-40 flex-col justify-end rounded-xl border border-white/10 p-4 shadow-card"
      >
        <h1 className="text-2xl font-extrabold tracking-tight text-white drop-shadow">Skyward</h1>
        <p className="mt-0.5 max-w-[88%] text-sm text-white/80">
          Cash out before it flies away. {rules?.houseEdge}
        </p>
      </GameCover>

      <CrashChart
        period={round?.period}
        multiplier={multiplier}
        status={round?.status}
        crashPoint={round?.crashPoint ?? null}
      />

      {settled || hasBet || pending ? (
        <div
          className={`mt-3 flex items-center justify-between gap-3 rounded-xl border px-3 py-2.5 text-sm ${
            settled && settled.status !== 'WON'
              ? 'border-game-red/40 bg-game-red/10'
              : 'border-game-green/40 bg-game-green/10'
          }`}
        >
          <span className="font-semibold">
            Your bet {formatRupees(settled?.amount ?? myBet?.amount ?? 0n)}
            {autoCashOut ? ` · auto ${Number(autoCashOut).toFixed(2)}×` : ''}
          </span>
          <span
            className={`shrink-0 font-bold tabular ${
              settled && settled.status !== 'WON' ? 'text-game-red' : 'text-game-green'
            }`}
          >
            {settled
              ? settled.status === 'WON'
                ? `Won ${formatRupees(settled.payout)} at ${settled.cashedOutAt?.toFixed(2)}×`
                : 'Lost'
              : myBet?.cashedOutAt
                ? `Cashed out at ${myBet.cashedOutAt.toFixed(2)}×`
                : running && hasBet
                  ? `${formatRupees(live ?? '0')} now`
                  : hasBet && betting
                    ? 'In the round'
                    : 'Settling…'}
          </span>
        </div>
      ) : null}

      <div className="rail mt-3">
        {history.map((entry) => (
          <span
            key={entry.period}
            className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold tabular ${
              (entry.crashPoint ?? 0) >= 2
                ? 'bg-game-green/15 text-game-green'
                : 'bg-game-red/15 text-game-red'
            }`}
          >
            {entry.crashPoint?.toFixed(2)}×
          </span>
        ))}
      </div>

      {round ? (
        <div className="mt-3 grid grid-cols-2 gap-3">
          <Stat label="Players in round" value={round.betCount} />
          <Stat label="Staked this round" value={formatRupees(round.totalStaked)} />
        </div>
      ) : null}

      {cashOuts.length > 0 ? (
        <section className="mt-3">
          <p className="label-muted mb-1.5">Cashing out</p>
          <ul className="rail">
            {cashOuts.map((entry) => (
              <li
                key={`${entry.period}-${entry.username}`}
                className="chip shrink-0 bg-surface-raised px-3 py-1.5 text-xs"
              >
                <span className="text-ink-muted">{entry.username}</span>
                <span className="font-bold tabular text-game-green">
                  {entry.multiplier.toFixed(2)}×
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {player && !rules ? (
        <section className="mt-4 space-y-3" aria-busy>
          <BetPanelSkeleton error={rulesError} onRetry={() => void retryRules()} />
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-14 w-full" />
        </section>
      ) : null}

      {player && rules ? (
        <section className="mt-4 space-y-3">
          {/* Shown before the bet, because it is what the bet will be priced at. The
              multiplier is whatever target the player cashes out at, so there is no
              single figure for it here — the return and the mode are the fixed part. */}
          {/* <ModeStrip
            config={modeConfig}
            state={modeState}
            winChance={null}
            multiplier={autoCashOut || null}
            rtp={rtpPercent(modeConfig, 'crash', modeState?.mode ?? 'NORMAL')}
          /> */}

          <BetAmount
            amount={amount}
            onChange={setAmount}
            balance={player.balance}
            minBet={rules.minBet}
            maxBet={rules.maxBet}
          />

          <div className="card p-3">
            <div className="mb-2 flex items-center justify-between text-sm">
              <span className="text-ink-muted">Auto cash-out</span>
              <input
                value={autoCashOut}
                onChange={(event) => setAutoCashOut(event.target.value)}
                inputMode="decimal"
                aria-label="Auto cash-out multiplier"
                className="field w-24 py-1.5 text-right font-semibold tabular"
              />
            </div>
            <div className="rail">
              {allowedPresets(rules?.maxMultiplier).map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setAutoCashOut(preset)}
                  className={`chip ${autoCashOut === preset ? 'chip-on' : ''}`}
                >
                  {Number(preset).toFixed(2)}×
                </button>
              ))}
              <button
                type="button"
                onClick={() => setAutoCashOut('')}
                className={`chip ${autoCashOut === '' ? 'chip-on' : ''}`}
              >
                Manual
              </button>
            </div>
          </div>

          {hasBet && running && !myBet?.cashedOutAt ? (
            <ActionButton
              busy={busy}
              onClick={() => void cashOut()}
              className="btn w-full border border-black/20 bg-game-green py-4 text-base text-white"
            >
              Cash out at {multiplier.toFixed(2)}×
            </ActionButton>
          ) : (
            <ActionButton
              busy={busy}
              disabled={!betting || hasBet}
              onClick={() => void placeBet()}
              className="btn-primary w-full py-4"
            >
              {hasBet ? 'Bet placed' : betting ? `Bet ${formatRupees(amount)}` : 'Betting closed'}
            </ActionButton>
          )}

          {error ? <p className="text-sm font-semibold text-game-red">{error}</p> : null}
          {!connected ? (
            <p className="text-xs text-ink-muted">Live updates are reconnecting.</p>
          ) : null}
        </section>
      ) : null}

      <WinBurst
        token={settled?.status === 'WON' ? settled.period : null}
        big={settled ? BigInt(settled.payout) >= BigInt(settled.amount) * 5n : false}
      />

      {/* Stated plainly, beside the proof. A ceiling changes what can be bet on, so it
          belongs with the other facts about the round rather than buried in the rules. */}
      {rules?.maxMultiplier ? (
        <section className="card mt-4 p-3 text-xs text-ink-muted">
          <p className="font-semibold text-ink">
            Rounds are capped at {rules.maxMultiplier.toFixed(2)}×
          </p>
          <p className="mt-1 leading-relaxed">
            A round never runs past this, so auto cash-out cannot be set higher. Anything below it
            is unaffected — the chance of reaching any target under the cap, and what it pays, are
            exactly what they were.
          </p>
        </section>
      ) : null}

      {rules?.commitment ? (
        <section className="card mt-4 p-3 text-xs text-ink-muted">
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

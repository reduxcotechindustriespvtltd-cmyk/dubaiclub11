'use client';

import { useEffect, useState } from 'react';
import { useAuth } from '@/lib/auth-context';
import { useOriginals } from '@/lib/use-originals';
import { formatRupees } from '@/lib/format';
import { BetAmount } from '@/components/bet-amount';
import { GameBoard } from '@/components/game-board';
import { GameShell } from '@/components/game-shell';
import { BetPanelSkeleton } from '@/components/skeleton';
import { ActionButton } from '@/components/spinner';
import { WinBurst } from '@/components/win-burst';
import { Outcome, Stat } from '@/components/ui';

const TARGETS = ['1.50', '2.00', '5.00', '10.00', '100.00'];

export default function LimboPage() {
  const { player } = useAuth();
  const { rules, result, error, rulesError, retryRules, busy, play, celebrate } =
    useOriginals('limbo');
  const [amount, setAmount] = useState<bigint>(100n);
  const [target, setTarget] = useState('2.00');

  const parsed = Number(target);
  const valid = Number.isFinite(parsed) && parsed >= 1.01 && parsed <= 1_000_000;
  const drawn = result?.outcome.result as number | undefined;
  const won = result?.outcome.won as boolean | undefined;
  const shown = useCountUp(drawn, result?.betId);

  return (
    <GameShell
      game="limbo"
      title="Limbo"
      subtitle="Pick a multiplier and hope the draw reaches it."
    >
      <div className="space-y-4">
        <GameBoard
          game="limbo"
          className={`grid h-44 place-items-center transition-colors ${
            won === undefined ? '' : won ? 'bg-game-green/10' : 'bg-game-red/10'
          }`}
        >
          <div className="text-center">
            <p
              className={`text-[52px] font-extrabold leading-none tabular drop-shadow ${
                won === undefined ? 'text-ink' : won ? 'text-game-green' : 'text-game-red'
              }`}
            >
              {shown !== undefined ? `${shown.toFixed(2)}×` : '—'}
            </p>
            <p className="mt-1 text-sm text-ink-muted">
              {valid ? `needs ${parsed.toFixed(2)}× or higher` : 'enter a target above 1.01×'}
            </p>
          </div>
        </GameBoard>

        <label className="card block p-3 text-sm">
          <span className="text-ink-muted">Target multiplier</span>
          <input
            value={target}
            inputMode="decimal"
            onChange={(event) => setTarget(event.target.value)}
            aria-label="Target multiplier"
            className="mt-1 w-full rounded-lg border border-line bg-surface-sunken px-3 py-2.5 text-lg font-bold tabular"
          />
          <div className="rail mt-2">
            {TARGETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setTarget(preset)}
                className={`chip ${
                  target === preset
                    ? 'bg-game-violet text-white'
                    : 'bg-surface-sunken text-ink-muted'
                }`}
              >
                {Number(preset).toFixed(2)}×
              </button>
            ))}
          </div>
        </label>

        <div className="grid grid-cols-2 gap-3">
          <Stat label="Win chance" value={valid ? `${((0.99 / parsed) * 100).toFixed(4)}%` : '—'} />
          <Stat
            label="To win"
            value={valid ? formatRupees(BigInt(Math.floor(Number(amount) * parsed))) : '—'}
          />
        </div>

        {rules ? (
          <BetAmount
            amount={amount}
            onChange={setAmount}
            balance={player?.balance ?? '0'}
            minBet={rules.minBet}
            maxBet={rules.maxBet}
          />
        ) : (
          <BetPanelSkeleton error={rulesError} onRetry={() => void retryRules()} />
        )}

        <ActionButton
          busy={busy}
          disabled={!valid}
          onClick={() => void play({ amount: amount.toString(), target: parsed })}
          className="btn-primary w-full py-4"
        >
          Play {formatRupees(amount)}
        </ActionButton>

        {result ? (
          <Outcome tone={won ? 'win' : 'neutral'}>
            {won ? `Won ${formatRupees(result.payout)}` : 'No win this time'}
          </Outcome>
        ) : null}
        {error ? <p className="text-sm font-semibold text-game-red">{error}</p> : null}
        <WinBurst token={celebrate?.token ?? null} big={celebrate?.big} />
      </div>
    </GameShell>
  );
}

/**
 * Counts up to the drawn multiplier over a fifth of a second. The number is the whole
 * game, so it arriving instantly reads as nothing having happened.
 */
function useCountUp(value: number | undefined, key: string | undefined): number | undefined {
  const [shown, setShown] = useState<number | undefined>(value);

  useEffect(() => {
    if (value === undefined) return;
    const started = Date.now();
    const duration = 220;
    const timer = setInterval(() => {
      const progress = Math.min(1, (Date.now() - started) / duration);
      setShown(1 + (value - 1) * progress);
      if (progress === 1) clearInterval(timer);
    }, 24);
    return () => clearInterval(timer);
  }, [value, key]);

  return shown;
}

'use client';

import { useEffect, useState } from 'react';
import { diceMultiplier, diceWinChance } from '@gamezone/game-math';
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

export default function DicePage() {
  const { player } = useAuth();
  const { rules, result, error, rulesError, retryRules, busy, play, celebrate } =
    useOriginals('dice');
  const [amount, setAmount] = useState<bigint>(100n);
  const [target, setTarget] = useState(50);
  const [direction, setDirection] = useState<'OVER' | 'UNDER'>('UNDER');
  const [rolls, setRolls] = useState<Array<{ id: string; roll: number; won: boolean }>>([]);

  // Shown before betting so the price of a choice is never a surprise.
  let chance = 0;
  let multiplier = 0;
  try {
    chance = diceWinChance(target, direction);
    multiplier = diceMultiplier(target, direction);
  } catch {
    // Target out of range; the button stays disabled below.
  }

  const roll = result?.outcome.roll as number | undefined;
  const won = result?.outcome.won as boolean | undefined;
  // The number tumbles for a moment before settling on what the server sent.
  const shown = useRollIn(roll, result?.betId);

  // A short rail of what just happened, so a streak is visible without opening history.
  useEffect(() => {
    if (!result || roll === undefined) return;
    setRolls((current) =>
      current[0]?.id === result.betId
        ? current
        : [{ id: result.betId, roll, won: Boolean(won) }, ...current].slice(0, 12),
    );
  }, [result, roll, won]);

  return (
    <GameShell game="dice" title="Dice" subtitle="Roll under or over your target. 99% return.">
      <div className="space-y-4">
        <GameBoard game="dice" className="p-4">
          <p className="text-center label-muted">
            {roll === undefined ? 'Your roll' : won ? 'Win' : 'No win'}
          </p>
          <p
            key={result?.betId ?? 'idle'}
            className={`text-center text-5xl font-extrabold tabular ${
              roll === undefined
                ? 'text-ink-muted/40'
                : won
                  ? 'animate-pop text-game-green'
                  : 'animate-pop text-game-red'
            }`}
          >
            {shown !== undefined ? shown.toFixed(2) : '00.00'}
          </p>

          {/* The whole 0–100 range, with the winning side coloured. */}
          <div className="relative mt-5 h-3 rounded-full bg-game-red/30">
            <div
              className="absolute inset-y-0 rounded-full bg-game-green shadow-[0_0_12px_rgba(22,199,132,0.45)] transition-all duration-200"
              style={
                direction === 'UNDER'
                  ? { left: 0, width: `${target}%` }
                  : { left: `${target}%`, right: 0 }
              }
            />
            {roll !== undefined ? (
              <span
                className="absolute -top-1.5 h-6 w-1.5 -translate-x-1/2 rounded-full bg-ink shadow transition-[left] duration-500 ease-out"
                style={{ left: `${roll}%` }}
                aria-hidden
              />
            ) : null}
          </div>
          <div className="mt-1.5 flex justify-between text-[11px] tabular text-ink-muted">
            <span>0</span>
            <span className="font-semibold text-ink">
              {direction === 'UNDER' ? 'under' : 'over'} {target.toFixed(2)}
            </span>
            <span>100</span>
          </div>

          {rolls.length > 0 ? (
            <div className="rail mt-4">
              {rolls.map((entry) => (
                <span
                  key={entry.id}
                  className={`chip px-2.5 py-1 text-xs tabular ${
                    entry.won ? 'bg-game-green/15 text-game-green' : 'bg-game-red/15 text-game-red'
                  }`}
                >
                  {entry.roll.toFixed(2)}
                </span>
              ))}
            </div>
          ) : null}
        </GameBoard>

        <div className="segmented">
          {(['UNDER', 'OVER'] as const).map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => setDirection(value)}
              className={`segment ${direction === value ? 'segment-on' : ''}`}
            >
              Roll {value.toLowerCase()}
            </button>
          ))}
        </div>

        <label className="card block p-3 text-sm">
          <div className="flex justify-between">
            <span className="text-ink-muted">Target</span>
            <span className="tabular font-semibold">{target.toFixed(2)}</span>
          </div>
          <input
            type="range"
            min={2}
            max={98}
            step={1}
            value={target}
            onChange={(event) => setTarget(Number(event.target.value))}
            className="mt-2 w-full accent-game-violet"
          />
        </label>

        <div className="grid grid-cols-2 gap-3">
          <Stat label="Win chance" value={`${chance.toFixed(2)}%`} />
          <Stat label="Pays" value={`${multiplier.toFixed(2)}×`} />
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
          disabled={multiplier === 0}
          onClick={() => void play({ amount: amount.toString(), target, direction })}
          className="btn-primary w-full py-4"
        >
          Roll {formatRupees(amount)}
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
 * Tumbles toward the rolled number over a fifth of a second. The roll is already
 * decided by the server before this runs; it only decides how it is shown.
 */
function useRollIn(value: number | undefined, key: string | undefined): number | undefined {
  const [shown, setShown] = useState<number | undefined>(value);

  useEffect(() => {
    if (value === undefined) return;
    const started = Date.now();
    const duration = 420;
    const timer = setInterval(() => {
      const progress = Math.min(1, (Date.now() - started) / duration);
      // Random while it tumbles, exact the moment it lands.
      setShown(progress === 1 ? value : Math.random() * 100);
      if (progress === 1) clearInterval(timer);
    }, 45);
    return () => clearInterval(timer);
  }, [value, key]);

  return shown;
}

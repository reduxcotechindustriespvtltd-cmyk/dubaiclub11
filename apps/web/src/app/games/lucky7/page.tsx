'use client';

import { useState } from 'react';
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

const PICKS = [
  { value: 'DOWN' as const, label: 'Under 7' },
  { value: 'SEVEN' as const, label: 'Exactly 7' },
  { value: 'UP' as const, label: 'Over 7' },
];
type Pick = (typeof PICKS)[number]['value'];

/** The pips on each face, as a 3x3 grid of filled cells. */
const PIPS: Record<number, number[]> = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

function Die({ face }: { face: number | null }) {
  return (
    <div className="grid h-20 w-20 grid-cols-3 gap-1 rounded-xl bg-white p-2 shadow-card ring-1 ring-black/10">
      {Array.from({ length: 9 }, (_, cell) => (
        <span
          key={cell}
          className={`rounded-full ${
            face !== null && (PIPS[face] ?? []).includes(cell) ? 'bg-slate-900' : ''
          }`}
        />
      ))}
    </div>
  );
}

export default function Lucky7Page() {
  const { player } = useAuth();
  const { rules, result, error, rulesError, retryRules, busy, play, celebrate } =
    useOriginals('lucky7');
  const [amount, setAmount] = useState<bigint>(100n);
  const [pick, setPick] = useState<Pick>('DOWN');

  const dice = result?.outcome.dice as number[] | undefined;
  const totalRolled = result?.outcome.total as number | undefined;
  const won = result?.outcome.won as boolean | undefined;

  return (
    <GameShell
      game="lucky7"
      title="Lucky 7 Up-Down"
      subtitle="Two dice. Bet on a total under seven, over seven, or exactly seven."
    >
      <div className="space-y-4">
        <GameBoard game="lucky7" className="flex flex-col items-center gap-3 p-5">
          <div className="flex gap-4">
            <Die face={dice?.[0] ?? null} />
            <Die face={dice?.[1] ?? null} />
          </div>
          <p className="text-3xl font-extrabold tabular">
            {totalRolled ?? '—'}
            <span className="ml-2 text-sm font-semibold text-ink-muted">
              {totalRolled === undefined
                ? ''
                : totalRolled < 7
                  ? 'under seven'
                  : totalRolled > 7
                    ? 'over seven'
                    : 'seven'}
            </span>
          </p>
        </GameBoard>

        <div className="segmented">
          {PICKS.map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => setPick(option.value)}
              className={`segment ${pick === option.value ? 'segment-on' : ''}`}
            >
              {option.label} · {rules?.multipliers[option.value]?.toFixed(2) ?? '—'}×
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Stat label="Pays" value={`${(rules?.multipliers[pick] ?? 0).toFixed(2)}×`} />
          <Stat
            label="To win"
            value={formatRupees(
              BigInt(Math.floor(Number(amount) * (rules?.multipliers[pick] ?? 0))),
            )}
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
          onClick={() => void play({ amount: amount.toString(), pick })}
          className="btn-primary w-full py-4"
        >
          Roll {formatRupees(amount)}
        </ActionButton>

        {totalRolled !== undefined ? (
          <Outcome tone={won ? 'win' : 'loss'}>
            {won
              ? `Total ${totalRolled} — won ${formatRupees(result?.payout ?? '0')}`
              : `Total ${totalRolled}`}
          </Outcome>
        ) : null}
        {error ? <p className="text-sm font-semibold text-game-red">{error}</p> : null}
        <WinBurst token={celebrate?.token ?? null} big={celebrate?.big} />
      </div>
    </GameShell>
  );
}

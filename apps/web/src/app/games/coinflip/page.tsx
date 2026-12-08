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

const SIDES = ['HEADS', 'TAILS'] as const;
type Side = (typeof SIDES)[number];

/** One coin in the row of results: gold for a flip that matched, slate for one that did not. */
function Coin({ side, matched }: { side: Side | null; matched: boolean }) {
  return (
    <div
      className={`grid h-11 w-11 shrink-0 place-items-center rounded-full text-[10px] font-extrabold uppercase tracking-wider ${
        side === null
          ? 'bg-black/30 text-ink-muted'
          : matched
            ? 'bg-game-gold text-[#2e1065]'
            : 'bg-slate-700 text-slate-300'
      }`}
    >
      {side === null ? '?' : side === 'HEADS' ? 'H' : 'T'}
    </div>
  );
}

export default function CoinflipPage() {
  const { player } = useAuth();
  const { rules, result, error, rulesError, retryRules, busy, play, celebrate } =
    useOriginals('coinflip');
  const [amount, setAmount] = useState<bigint>(100n);
  const [call, setCall] = useState<Side>('HEADS');
  const [streak, setStreak] = useState(1);

  const flips = (result?.outcome.flips as Side[] | undefined) ?? [];
  const matched = (result?.outcome.matched as number | undefined) ?? 0;
  const won = result?.outcome.won as boolean | undefined;
  const playedStreak = (result?.outcome.streak as number | undefined) ?? streak;

  const quoted = rules?.multipliers[String(streak)] ?? 0;
  const maxStreak = rules?.maxStreak ?? 12;

  return (
    <GameShell
      game="coinflip"
      title="Coin Flip"
      subtitle="Call a side and say how many flips in a row have to land on it. Every one of them must come in."
    >
      <div className="space-y-4">
        <GameBoard
          game="coinflip"
          className="flex min-h-[7rem] flex-wrap items-center justify-center gap-2 p-5"
        >
          {flips.length > 0
            ? flips.map((side, index) => (
                <Coin
                  // Flips are positional and a round is replaced whole, so the index is stable.
                  key={`${result?.betId ?? 'none'}-${String(index)}`}
                  side={side}
                  matched={index < matched}
                />
              ))
            : Array.from({ length: streak }, (_, index) => (
                <Coin key={`empty-${String(index)}`} side={null} matched={false} />
              ))}
        </GameBoard>

        <div className="segmented">
          {SIDES.map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => setCall(value)}
              className={`segment capitalize ${call === value ? 'segment-on' : ''}`}
            >
              {value.toLowerCase()}
            </button>
          ))}
        </div>

        <div>
          <label
            htmlFor="coinflip-streak"
            className="mb-2 flex items-center justify-between text-xs font-bold uppercase tracking-wider text-ink-muted"
          >
            <span>Flips in a row</span>
            <span className="text-game-gold">{streak}</span>
          </label>
          <input
            id="coinflip-streak"
            type="range"
            min={1}
            max={maxStreak}
            step={1}
            value={streak}
            onChange={(event) => setStreak(Number(event.target.value))}
            className="w-full"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Stat label="Pays" value={`${quoted.toFixed(2)}×`} />
          <Stat label="To win" value={formatRupees(BigInt(Math.floor(Number(amount) * quoted)))} />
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
          onClick={() => void play({ amount: amount.toString(), call, streak })}
          className="btn-primary w-full py-4"
        >
          Flip {formatRupees(amount)} on {streak} × {call.toLowerCase()}
        </ActionButton>

        {won !== undefined ? (
          <Outcome tone={won ? 'win' : 'loss'}>
            {won
              ? `${playedStreak} in a row — won ${formatRupees(result?.payout ?? '0')}`
              : `${matched} of ${playedStreak} before it broke`}
          </Outcome>
        ) : null}
        {error ? <p className="text-sm font-semibold text-game-red">{error}</p> : null}
        <WinBurst token={celebrate?.token ?? null} big={celebrate?.big} />
      </div>
    </GameShell>
  );
}

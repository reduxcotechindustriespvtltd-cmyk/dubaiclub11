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
import { PlayingCard } from '@/components/playing-card';
import { WinBurst } from '@/components/win-burst';
import { Outcome, Stat } from '@/components/ui';

const PICKS = ['LOWER', 'SAME', 'HIGHER'] as const;
type Pick = (typeof PICKS)[number];

export default function HiloPage() {
  const { player } = useAuth();
  const { rules, result, error, rulesError, retryRules, busy, play, celebrate } =
    useOriginals('hilo');
  const [amount, setAmount] = useState<bigint>(100n);
  const [pick, setPick] = useState<Pick>('HIGHER');

  const base = result?.outcome.base as string | undefined;
  const next = result?.outcome.next as string | undefined;
  const outcome = result?.outcome.result as Pick | undefined;
  const won = result?.outcome.won as boolean | undefined;

  // The price depends on the card that is face up, which is only known after a deal.
  // Before the first one there is no base card, so the table is shown for a seven —
  // the middle of the deck, and the only rank where higher and lower cost the same.
  const shownRank = base ? base.slice(0, -1) : '7';
  const row = rules?.ranks.find((entry) => entry.rank === shownRank);
  const quoted = row ? row[pick] : null;

  return (
    <GameShell
      game="hilo"
      title="Hi-Lo"
      subtitle="A card is turned over. Call whether the next one off the same deck beats it, misses it, or matches it."
    >
      <div className="space-y-4">
        <GameBoard game="hilo" className="flex items-center justify-center gap-4 p-5">
          <div className="flex flex-col items-center gap-2">
            <PlayingCard card={base ?? null} size="lg" />
            <p className="text-xs font-bold uppercase tracking-wider text-ink-muted">showing</p>
          </div>
          <span
            aria-hidden
            className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-black/40 text-xs font-extrabold text-game-gold"
          >
            ?
          </span>
          <div className="flex flex-col items-center gap-2">
            <PlayingCard card={next ?? null} size="lg" highlight={won === true} />
            <p
              className={`text-xs font-bold uppercase tracking-wider ${
                won ? 'text-game-green' : 'text-ink-muted'
              }`}
            >
              {outcome ? outcome.toLowerCase() : 'next'}
            </p>
          </div>
        </GameBoard>

        <div className="segmented">
          {PICKS.map((value) => {
            const price = row ? row[value] : null;
            return (
              <button
                key={value}
                type="button"
                disabled={price === null}
                onClick={() => setPick(value)}
                className={`segment capitalize ${pick === value ? 'segment-on' : ''}`}
              >
                {value.toLowerCase()} · {price === null ? '—' : `${price.toFixed(2)}×`}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Stat label="Pays" value={quoted === null ? '—' : `${quoted.toFixed(2)}×`} />
          <Stat
            label="To win"
            value={formatRupees(BigInt(Math.floor(Number(amount) * (quoted ?? 0))))}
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
          Deal {formatRupees(amount)} on {pick.toLowerCase()}
        </ActionButton>

        {outcome ? (
          <Outcome tone={won ? 'win' : 'loss'}>
            {won
              ? `${next ?? ''} came ${outcome.toLowerCase()} — won ${formatRupees(result?.payout ?? '0')}`
              : `${next ?? ''} came ${outcome.toLowerCase()}`}
          </Outcome>
        ) : null}
        {error ? <p className="text-sm font-semibold text-game-red">{error}</p> : null}
        <WinBurst token={celebrate?.token ?? null} big={celebrate?.big} />
      </div>
    </GameShell>
  );
}

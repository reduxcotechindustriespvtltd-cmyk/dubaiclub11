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

const PICKS = ['DRAGON', 'TIE', 'TIGER'] as const;
type Pick = (typeof PICKS)[number];

function Side({
  name,
  card,
  winner,
}: {
  name: 'DRAGON' | 'TIGER';
  card: string | undefined;
  winner: Pick | undefined;
}) {
  return (
    <div className="flex flex-col items-center gap-2">
      <PlayingCard card={card ?? null} size="lg" highlight={winner === name} />
      <p
        className={`text-xs font-bold uppercase tracking-wider ${
          winner === name ? 'text-game-green' : 'text-ink-muted'
        }`}
      >
        {name.toLowerCase()}
      </p>
    </div>
  );
}

export default function DragonTigerPage() {
  const { player } = useAuth();
  const { rules, result, error, rulesError, retryRules, busy, play, celebrate } =
    useOriginals('dragon-tiger');
  const [amount, setAmount] = useState<bigint>(100n);
  const [pick, setPick] = useState<Pick>('DRAGON');

  const dragon = result?.outcome.dragon as string | undefined;
  const tiger = result?.outcome.tiger as string | undefined;
  const winner = result?.outcome.winner as Pick | undefined;
  const won = result?.outcome.won as boolean | undefined;

  return (
    <GameShell
      game="dragon-tiger"
      title="Dragon Tiger"
      subtitle="Two cards off the deck. The higher rank takes it, and equal ranks tie."
    >
      <div className="space-y-4">
        <GameBoard game="dragon-tiger" className="flex items-center justify-center gap-4 p-5">
          <Side name="DRAGON" card={dragon} winner={winner} />
          <span
            aria-hidden
            className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-black/40 text-xs font-extrabold text-game-gold"
          >
            VS
          </span>
          <Side name="TIGER" card={tiger} winner={winner} />
        </GameBoard>

        <div className="segmented">
          {PICKS.map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => setPick(value)}
              className={`segment capitalize ${pick === value ? 'segment-on' : ''}`}
            >
              {value.toLowerCase()} · {rules?.multipliers[value]?.toFixed(2) ?? '—'}×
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
          Deal {formatRupees(amount)} on {pick.toLowerCase()}
        </ActionButton>

        {winner ? (
          <Outcome tone={won ? 'win' : 'loss'}>
            {won
              ? `${winner.toLowerCase()} — won ${formatRupees(result?.payout ?? '0')}`
              : `${winner.toLowerCase()} took the hand`}
          </Outcome>
        ) : null}
        {error ? <p className="text-sm font-semibold text-game-red">{error}</p> : null}
        <WinBurst token={celebrate?.token ?? null} big={celebrate?.big} />
      </div>
    </GameShell>
  );
}

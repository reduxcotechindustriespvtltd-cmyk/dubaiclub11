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
import { PlayingCard } from '@/components/playing-card';
import { WinBurst } from '@/components/win-burst';
import { Outcome, Stat } from '@/components/ui';

const SIDES = ['ANDAR', 'BAHAR'] as const;
type Side = (typeof SIDES)[number];

export default function AndarBaharPage() {
  const { player } = useAuth();
  const { rules, result, error, rulesError, retryRules, busy, play, celebrate } =
    useOriginals('andar-bahar');
  const [amount, setAmount] = useState<bigint>(100n);
  const [side, setSide] = useState<Side>('ANDAR');

  const joker = result?.outcome.joker as string | undefined;
  const andar = (result?.outcome.andar as string[] | undefined) ?? [];
  const bahar = (result?.outcome.bahar as string[] | undefined) ?? [];
  const winner = result?.outcome.winner as Side | undefined;
  const won = result?.outcome.won as boolean | undefined;

  // The pile is laid down card by card rather than all at once, so the hand plays out.
  const dealt = useDeal(andar.length + bahar.length, result?.betId);

  return (
    <GameShell
      game="andar-bahar"
      title="Andar Bahar"
      subtitle="One joker, then cards left and right until a rank matches it."
    >
      <div className="space-y-4">
        <GameBoard game="andar-bahar" className="space-y-3 p-4">
          <div className="flex flex-col items-center gap-1">
            <p className="label-muted">Joker</p>
            <PlayingCard card={joker ?? null} size="lg" />
          </div>

          <div className="grid grid-cols-2 gap-3">
            {SIDES.map((name) => {
              const cards = name === 'ANDAR' ? andar : bahar;
              // Andar is dealt first, so it takes the odd cards off the shoe.
              const shown = cards.filter(
                (_, index) => index * 2 + (name === 'ANDAR' ? 1 : 2) <= dealt,
              );
              return (
                <div key={name} className="space-y-2">
                  <p
                    className={`text-center text-xs font-bold uppercase tracking-wider ${
                      winner === name && dealt >= andar.length + bahar.length
                        ? 'text-game-green'
                        : 'text-ink-muted'
                    }`}
                  >
                    {name.toLowerCase()}
                  </p>
                  <div className="flex min-h-[3.5rem] flex-wrap justify-center gap-1">
                    {shown.map((card, index) => (
                      <PlayingCard
                        key={`${card}-${index}`}
                        card={card}
                        size="sm"
                        highlight={index === shown.length - 1 && winner === name}
                      />
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </GameBoard>

        <div className="segmented">
          {SIDES.map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => setSide(value)}
              className={`segment capitalize ${side === value ? 'segment-on' : ''}`}
            >
              {value.toLowerCase()} · {rules?.multipliers[value]?.toFixed(2) ?? '—'}×
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Stat label="Chance" value={`${((rules?.chances[side] ?? 0) * 100 || 0).toFixed(1)}%`} />
          <Stat
            label="To win"
            value={formatRupees(
              BigInt(Math.floor(Number(amount) * (rules?.multipliers[side] ?? 0))),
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
          onClick={() => void play({ amount: amount.toString(), side })}
          className="btn-primary w-full py-4"
        >
          Deal {formatRupees(amount)} on {side.toLowerCase()}
        </ActionButton>

        {winner && dealt >= andar.length + bahar.length ? (
          <Outcome tone={won ? 'win' : 'loss'}>
            {won
              ? `${winner.toLowerCase()} caught it — won ${formatRupees(result?.payout ?? '0')}`
              : `${winner.toLowerCase()} caught it first`}
          </Outcome>
        ) : null}
        {error ? <p className="text-sm font-semibold text-game-red">{error}</p> : null}
        <WinBurst token={celebrate?.token ?? null} big={celebrate?.big} />
      </div>
    </GameShell>
  );
}

/** Counts cards onto the table, fast enough not to keep anyone waiting. */
function useDeal(total: number, betId: string | undefined) {
  const [dealt, setDealt] = useState(0);

  useEffect(() => {
    if (!betId || total === 0) return;
    setDealt(0);
    const step = Math.max(40, Math.min(160, 1_200 / total));
    const timer = setInterval(() => {
      setDealt((current) => {
        if (current >= total) {
          clearInterval(timer);
          return current;
        }
        return current + 1;
      });
    }, step);
    return () => clearInterval(timer);
  }, [betId, total]);

  return dealt;
}

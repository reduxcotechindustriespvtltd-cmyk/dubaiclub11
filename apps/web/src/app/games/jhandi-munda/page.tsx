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

const SYMBOLS = ['HEART', 'DIAMOND', 'CLUB', 'SPADE', 'FLAG', 'FACE'] as const;
type Symbol = (typeof SYMBOLS)[number];

/** How each face of the die is drawn, and the colour it carries. */
const FACES: Record<Symbol, { glyph: string; tone: string }> = {
  HEART: { glyph: '♥', tone: 'text-rose-500' },
  DIAMOND: { glyph: '♦', tone: 'text-rose-500' },
  CLUB: { glyph: '♣', tone: 'text-slate-900' },
  SPADE: { glyph: '♠', tone: 'text-slate-900' },
  FLAG: { glyph: '⚑', tone: 'text-amber-500' },
  FACE: { glyph: '☺', tone: 'text-amber-600' },
};

function Die({ face, highlight }: { face: Symbol | null; highlight: boolean }) {
  return (
    <div
      className={`grid h-14 w-14 shrink-0 place-items-center rounded-xl text-3xl transition ${
        face === null
          ? 'bg-black/30'
          : highlight
            ? 'bg-game-gold ring-2 ring-white/70'
            : 'bg-slate-100'
      }`}
    >
      {face === null ? (
        <span className="text-base text-ink-muted">?</span>
      ) : (
        <span className={highlight ? 'text-[#2e1065]' : FACES[face].tone}>{FACES[face].glyph}</span>
      )}
    </div>
  );
}

export default function JhandiMundaPage() {
  const { player } = useAuth();
  const { rules, result, error, rulesError, retryRules, busy, play, celebrate } =
    useOriginals('jhandi-munda');
  const [amount, setAmount] = useState<bigint>(100n);
  const [symbol, setSymbol] = useState<Symbol>('FLAG');

  const dice = (result?.outcome.dice as Symbol[] | undefined) ?? [];
  const count = (result?.outcome.count as number | undefined) ?? 0;
  const won = result?.outcome.won as boolean | undefined;
  const playedSymbol = (result?.outcome.symbol as Symbol | undefined) ?? symbol;

  // Every count pays the same per die, so one row of the paytable describes all of it.
  const perDie = rules?.multipliers['1'] ?? 0;

  return (
    <GameShell
      game="jhandi-munda"
      title="Jhandi Munda"
      subtitle="Six dice, six symbols. Name one, and every die that shows it pays."
    >
      <div className="space-y-4">
        <GameBoard
          game="jhandi-munda"
          className="flex min-h-[7rem] flex-wrap items-center justify-center gap-2 p-5"
        >
          {dice.length > 0
            ? dice.map((face, index) => (
                <Die
                  key={`${result?.betId ?? 'none'}-${String(index)}`}
                  face={face}
                  highlight={face === playedSymbol}
                />
              ))
            : Array.from({ length: 6 }, (_, index) => (
                <Die key={`empty-${String(index)}`} face={null} highlight={false} />
              ))}
        </GameBoard>

        <div className="grid grid-cols-3 gap-2">
          {SYMBOLS.map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => setSymbol(value)}
              className={`flex flex-col items-center gap-1 rounded-xl py-3 text-2xl transition ${
                symbol === value ? 'bg-game-gold text-[#2e1065]' : 'bg-black/30'
              }`}
            >
              <span className={symbol === value ? '' : FACES[value].tone}>
                {FACES[value].glyph}
              </span>
              <span className="text-[10px] font-bold uppercase tracking-wider">
                {value.toLowerCase()}
              </span>
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Stat label="Pays per die" value={`${perDie.toFixed(2)}×`} />
          <Stat
            label="If all six land"
            value={formatRupees(
              BigInt(Math.floor(Number(amount) * (rules?.multipliers['6'] ?? 0))),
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
          onClick={() => void play({ amount: amount.toString(), symbol })}
          className="btn-primary w-full py-4"
        >
          Throw {formatRupees(amount)} on {symbol.toLowerCase()}
        </ActionButton>

        {won !== undefined ? (
          <Outcome tone={won ? 'win' : 'loss'}>
            {won
              ? `${count} of six showed ${playedSymbol.toLowerCase()} — won ${formatRupees(result?.payout ?? '0')}`
              : `no die showed ${playedSymbol.toLowerCase()}`}
          </Outcome>
        ) : null}
        {error ? <p className="text-sm font-semibold text-game-red">{error}</p> : null}
        <WinBurst token={celebrate?.token ?? null} big={celebrate?.big} />
      </div>
    </GameShell>
  );
}

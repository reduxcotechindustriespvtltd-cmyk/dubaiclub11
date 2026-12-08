'use client';

import { useEffect, useState } from 'react';
import { kenoTable, type KenoRisk } from '@gamezone/game-math';
import { useAuth } from '@/lib/auth-context';
import { useOriginals } from '@/lib/use-originals';
import { formatRupees } from '@/lib/format';
import { BetAmount } from '@/components/bet-amount';
import { GameBoard } from '@/components/game-board';
import { GameShell } from '@/components/game-shell';
import { BetPanelSkeleton } from '@/components/skeleton';
import { ActionButton } from '@/components/spinner';
import { WinBurst } from '@/components/win-burst';
import { Outcome } from '@/components/ui';

const NUMBERS = Array.from({ length: 40 }, (_, i) => i + 1);
const RISKS: KenoRisk[] = ['LOW', 'CLASSIC', 'MEDIUM', 'HIGH'];

export default function KenoPage() {
  const { player } = useAuth();
  const { rules, result, error, rulesError, retryRules, busy, play, celebrate } =
    useOriginals('keno');
  const [amount, setAmount] = useState<bigint>(100n);
  const [picks, setPicks] = useState<number[]>([]);
  const [risk, setRisk] = useState<KenoRisk>('CLASSIC');
  // The draw arrives in one response; it is revealed ball by ball so a near miss reads.
  const [revealed, setRevealed] = useState(0);

  const draw = result?.outcome.draw as number[] | undefined;
  const hits = result?.outcome.hits as number | undefined;
  const table = picks.length > 0 ? kenoTable(picks.length, risk) : [];
  const shown = draw?.slice(0, revealed) ?? [];
  const complete = draw !== undefined && revealed >= draw.length;

  useEffect(() => {
    if (!draw) return;
    setRevealed(0);
    let count = 0;
    const timer = setInterval(() => {
      count += 1;
      setRevealed(count);
      if (count >= draw.length) clearInterval(timer);
    }, 90);
    return () => clearInterval(timer);
  }, [result?.betId, draw]);

  function toggle(value: number) {
    setPicks((current) =>
      current.includes(value)
        ? current.filter((pick) => pick !== value)
        : current.length >= 10
          ? current
          : [...current, value],
    );
  }

  function numberClass(value: number): string {
    const drawn = shown.includes(value);
    const picked = picks.includes(value);
    if (drawn && picked) {
      return 'animate-pop bg-gradient-to-br from-game-green to-emerald-700 text-white ring-2 ring-white/40 shadow-[0_0_14px_rgba(22,199,132,0.5)]';
    }
    if (drawn) return 'animate-pop bg-surface-sunken text-ink ring-2 ring-game-green/60';
    if (picked) return 'bg-brand text-white ring-1 ring-white/25';
    return 'border border-line bg-gradient-to-b from-surface-raised to-surface-sunken text-ink-muted';
  }

  return (
    <GameShell game="keno" title="Keno" subtitle="Pick up to 10 numbers. Ten of forty are drawn.">
      <div className="space-y-4">
        <GameBoard game="keno" className="grid grid-cols-8 gap-1.5 p-3">
          {NUMBERS.map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => toggle(value)}
              className={`aspect-square rounded-lg text-xs font-bold transition-colors ${numberClass(value)}`}
            >
              {value}
            </button>
          ))}
        </GameBoard>

        <div className="flex items-center justify-between px-1 text-sm">
          <span className="text-ink-muted">
            {picks.length} of 10 picked
            {complete ? ` · ${hits} hit${hits === 1 ? '' : 's'}` : ''}
          </span>
          <button
            type="button"
            onClick={() => setPicks([])}
            className="text-sm font-semibold text-game-violet"
          >
            Clear
          </button>
        </div>

        <div className="segmented">
          {RISKS.map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => setRisk(value)}
              className={`segment text-xs capitalize ${risk === value ? 'segment-on' : ''}`}
            >
              {value.toLowerCase()}
            </button>
          ))}
        </div>

        {table.length > 0 ? (
          <div className="rail card p-2 text-[10px]">
            {table.map((value, index) =>
              value > 0 ? (
                <span
                  key={index}
                  className={`shrink-0 rounded px-1.5 py-1 font-bold tabular ${
                    complete && hits === index
                      ? 'bg-game-green text-white'
                      : 'bg-surface-sunken text-ink-muted'
                  }`}
                >
                  {index} hits · {value}×
                </span>
              ) : null,
            )}
          </div>
        ) : null}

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
          disabled={picks.length === 0}
          onClick={() => void play({ amount: amount.toString(), picks, risk })}
          className="btn-primary w-full py-4"
        >
          Play {formatRupees(amount)}
        </ActionButton>

        {result && complete ? (
          <Outcome tone={Number(result.payout) > 0 ? 'win' : 'neutral'}>
            {hits} hit{hits === 1 ? '' : 's'} — {formatRupees(result.payout)} Rupees
          </Outcome>
        ) : null}
        {error ? <p className="text-sm font-semibold text-game-red">{error}</p> : null}
        <WinBurst token={celebrate?.token ?? null} big={celebrate?.big} />
      </div>
    </GameShell>
  );
}

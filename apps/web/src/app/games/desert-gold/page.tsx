'use client';

import { useEffect, useState } from 'react';
import { SLOT_REELS, SLOT_ROWS, SLOT_STRIP, SLOT_STRIP_LENGTH } from '@gamezone/game-math';
import { useAuth } from '@/lib/auth-context';
import { useOriginals } from '@/lib/use-originals';
import { formatCoins } from '@/lib/format';
import { BetAmount } from '@/components/bet-amount';
import { GameBoard } from '@/components/game-board';
import { GameShell } from '@/components/game-shell';
import { BetPanelSkeleton } from '@/components/skeleton';
import { ActionButton } from '@/components/spinner';
import { WinBurst } from '@/components/win-burst';
import { Outcome, Stat } from '@/components/ui';

/**
 * What each symbol looks like on the reels, in the order the API lists them.
 *
 * The three card ranks are letters rather than emoji on purpose: 🇰 and 🇶 are regional
 * indicators, which a phone draws as a dotted box when they are not part of a flag pair,
 * and 🅰️ comes out as a red tile that reads as a different symbol entirely.
 */
const FACES = ['7️⃣', '💎', '👑', '🪔', '🐪', 'A', 'K', 'Q'];

/**
 * Where the reels rest before the first spin.
 *
 * Taken off the real strip at arbitrary stops, so the machine shows symbols rather than
 * a grid of question marks. It is artwork and nothing else — no bet is settled against
 * it, and the first spin replaces it with the stops the seeds actually drew.
 */
const RESTING: number[][] = Array.from({ length: SLOT_ROWS }, (_, row) =>
  Array.from(
    { length: SLOT_REELS },
    (_, reel) => SLOT_STRIP[(reel * 7 + row * 3 + 5) % SLOT_STRIP_LENGTH] as number,
  ),
);

interface LineWin {
  line: number;
  symbol: number;
  matches: number;
  multiplier: number;
}

export default function DesertGoldPage() {
  const { player } = useAuth();
  const { rules, result, error, busy, play, celebrate } = useOriginals('desert-gold');
  const [amount, setAmount] = useState<bigint>(100n);

  const grid = result?.outcome.grid as number[][] | undefined;
  const wins = (result?.outcome.wins as LineWin[] | undefined) ?? [];
  const multiplier = (result?.outcome.multiplier as number | undefined) ?? 0;
  const spinning = useSpinning(busy);

  // Which cells a winning line lit up, so they can be marked once the reels stop.
  const lit = new Set<string>();
  if (!spinning) {
    for (const win of wins) {
      const line = rules?.lines[win.line] ?? [];
      for (let reel = 0; reel < win.matches; reel += 1) lit.add(`${line[reel]}-${reel}`);
    }
  }

  return (
    <GameShell
      game="desert-gold"
      title="Desert Gold"
      subtitle="Five reels and ten lines. One stake covers every line on the machine."
    >
      <div className="space-y-4">
        <GameBoard game="desert-gold" className="p-3">
          <div className="grid grid-cols-5 gap-1.5">
            {Array.from({ length: 3 }, (_, row) =>
              Array.from({ length: 5 }, (_, reel) => {
                const key = `${row}-${reel}`;
                // Before the first spin, and while one is running, the reels show the
                // resting arrangement rather than placeholders.
                const symbol = (spinning ? undefined : grid?.[row]?.[reel]) ?? (RESTING[row] as number[])[reel];
                return (
                  <div
                    key={key}
                    className={`grid aspect-square place-items-center rounded-lg text-2xl transition-colors ${
                      lit.has(key)
                        ? 'bg-game-gold/25 ring-2 ring-game-gold'
                        : 'border border-line bg-surface-sunken'
                    } ${spinning ? 'animate-pulse opacity-60 blur-[2px]' : ''}`}
                  >
                    {FACES[symbol] ?? '?'}
                  </div>
                );
              }),
            )}
          </div>
        </GameBoard>

        <div className="grid grid-cols-3 gap-3">
          <Stat label="Lines" value={rules?.lines.length ?? 10} />
          <Stat label="This spin" value={`${spinning ? 0 : multiplier.toFixed(2)}×`} />
          <Stat
            label="Return"
            value={`${((rules?.returnToPlayer ?? 0) * 100).toFixed(2)}%`}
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
          <BetPanelSkeleton />
        )}

        <ActionButton
          busy={busy}
          onClick={() => void play({ amount: amount.toString() })}
          className="btn-primary w-full py-4"
        >
          Spin {formatCoins(amount)}
        </ActionButton>

        {!spinning && wins.length > 0 ? (
          <div className="card space-y-1 p-3 text-sm">
            {wins.map((win) => (
              <div key={win.line} className="flex justify-between">
                <span className="text-ink-muted">
                  Line {win.line + 1} · {FACES[win.symbol] ?? '?'} ×{win.matches}
                </span>
                <span className="font-semibold tabular">{win.multiplier}×</span>
              </div>
            ))}
          </div>
        ) : null}

        <PayTable rules={rules} />

        {grid && !spinning ? (
          <Outcome tone={multiplier > 0 ? 'win' : 'loss'}>
            {multiplier > 0
              ? `${wins.length} line${wins.length === 1 ? '' : 's'} paid — ${formatCoins(
                  result?.payout ?? '0',
                )} coins`
              : 'No line paid'}
          </Outcome>
        ) : null}
        {error ? <p className="text-sm font-semibold text-game-red">{error}</p> : null}
        <WinBurst token={celebrate?.token ?? null} big={celebrate?.big} />
      </div>
    </GameShell>
  );
}

/** The published paytable, in multiples of the stake on a spin. */
function PayTable({ rules }: { rules: { paytable: number[][] } | null }) {
  const [open, setOpen] = useState(false);
  if (!rules) return null;

  return (
    <section className="card p-3">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="flex w-full items-center justify-between text-sm font-semibold"
      >
        What the symbols pay
        <span className="text-ink-muted">{open ? 'hide' : 'show'}</span>
      </button>
      {open ? (
        <table className="mt-2 w-full text-sm">
          <thead>
            <tr className="text-left text-[11px] uppercase tracking-wider text-ink-muted">
              <th className="font-semibold">Symbol</th>
              <th className="text-right font-semibold">3</th>
              <th className="text-right font-semibold">4</th>
              <th className="text-right font-semibold">5</th>
            </tr>
          </thead>
          <tbody>
            {rules.paytable.map((pays, symbol) => (
              <tr key={symbol}>
                <td className="py-0.5 text-lg">{FACES[symbol] ?? '?'}</td>
                {pays.map((pay, index) => (
                  <td key={index} className="py-0.5 text-right tabular">
                    {pay}×
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
    </section>
  );
}

/**
 * Holds the reels turning for a moment after the server answers, so a spin looks like a
 * spin. Tied to the request rather than to the result, so a bet that was refused stops
 * the reels too instead of leaving them going forever.
 */
function useSpinning(busy: boolean) {
  const [spinning, setSpinning] = useState(false);

  useEffect(() => {
    if (busy) {
      setSpinning(true);
      return;
    }
    const timer = setTimeout(() => setSpinning(false), 1_200);
    return () => clearTimeout(timer);
  }, [busy]);

  return spinning;
}

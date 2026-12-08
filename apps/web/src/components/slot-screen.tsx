'use client';

import { useEffect, useState } from 'react';
import { useAuth } from '@/lib/auth-context';
import { useOriginals, type SlotRules } from '@/lib/use-originals';
import { formatRupees } from '@/lib/format';
import { BetAmount } from '@/components/bet-amount';
import { GameBoard } from '@/components/game-board';
import { GameShell } from '@/components/game-shell';
import { BetPanelSkeleton } from '@/components/skeleton';
import { ActionButton } from '@/components/spinner';
import { WinBurst } from '@/components/win-burst';
import { Outcome, Stat } from '@/components/ui';

/**
 * The screen every slot cabinet uses.
 *
 * Nothing here is particular to one machine: the grid is sized from the rules the server
 * publishes, the lines and the paytable come from the same place, and a page only has to
 * say which slug it is and what its symbols look like. A cabinet whose paytable changed
 * on the server would redraw correctly without this file being touched.
 */

/** The slugs this screen can be pointed at — the slot cabinets, and nothing else. */
export type SlotGame = 'desert-gold' | 'fruit-blast' | 'temple-riches' | 'neon-777';

interface LineWin {
  line: number;
  symbol: number;
  matches: number;
  multiplier: number;
}

export function SlotScreen({
  game,
  title,
  subtitle,
  faces,
}: {
  game: SlotGame;
  title: string;
  subtitle: string;
  /** What each symbol looks like, in the order the server lists them. */
  faces: readonly string[];
}) {
  const { player } = useAuth();
  // The hook has already picked this machine out of the rules it fetched, so what
  // comes back here is this cabinet and nothing else. It used to be renamed to
  // `allRules` and then indexed by the game a second time, which quietly produced
  // undefined for every machine: no paytable, no lines, no stake picker, and a
  // loading skeleton that never resolved because nothing was still loading. A cast
  // was the only reason the compiler allowed it, which is why the cast is gone.
  const { rules, result, error, rulesError, retryRules, busy, play, celebrate } =
    useOriginals(game);
  const [amount, setAmount] = useState<bigint>(100n);
  const grid = result?.outcome.grid as number[][] | undefined;
  const wins = (result?.outcome.wins as LineWin[] | undefined) ?? [];
  const multiplier = (result?.outcome.multiplier as number | undefined) ?? 0;
  const spinning = useSpinning(busy);

  const reels = rules?.reels ?? 5;
  const rows = rules?.rows ?? 3;

  // Which cells a winning line lit up, so they can be marked once the reels stop.
  const lit = new Set<string>();
  if (!spinning) {
    for (const win of wins) {
      const line = rules?.lines[win.line] ?? [];
      for (let reel = 0; reel < win.matches; reel += 1) lit.add(`${line[reel]}-${reel}`);
    }
  }

  return (
    <GameShell game={game} title={title} subtitle={subtitle}>
      <div className="space-y-4">
        <GameBoard game={game} className="p-3">
          {/* Sized from the machine rather than from a constant: a three-reel cabinet
              and a five-by-four one both come out square-celled and full width. */}
          <div
            className="grid gap-1.5"
            style={{ gridTemplateColumns: `repeat(${reels}, minmax(0, 1fr))` }}
          >
            {Array.from({ length: rows }, (_, row) =>
              Array.from({ length: reels }, (_, reel) => {
                const key = `${row}-${reel}`;
                // Before the first spin, and while one is running, the reels show a
                // resting arrangement rather than placeholders. It is artwork only —
                // no bet is ever settled against it.
                const symbol =
                  (spinning ? undefined : grid?.[row]?.[reel]) ??
                  restingSymbol(row, reel, faces.length);
                return (
                  <div
                    key={key}
                    className={`grid aspect-square place-items-center rounded-lg text-2xl transition-colors ${
                      lit.has(key)
                        ? 'bg-game-gold/25 ring-2 ring-game-gold'
                        : 'border border-line bg-surface-sunken'
                    } ${spinning ? 'animate-pulse opacity-60 blur-[2px]' : ''}`}
                  >
                    {faces[symbol] ?? '?'}
                  </div>
                );
              }),
            )}
          </div>
        </GameBoard>

        <div className="grid grid-cols-3 gap-3">
          <Stat label="Lines" value={rules?.lines.length ?? '—'} />
          <Stat label="This spin" value={`${spinning ? 0 : multiplier.toFixed(2)}×`} />
          <Stat label="Return" value={`${((rules?.returnToPlayer ?? 0) * 100).toFixed(2)}%`} />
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

        {/* Nothing to spin for until the machine's own limits have arrived: without
            them the stake is a guess, and the server refuses it. */}
        <ActionButton
          busy={busy}
          disabled={!rules}
          onClick={() => void play({ amount: amount.toString() })}
          className="btn-primary w-full py-4"
        >
          Spin {formatRupees(amount)}
        </ActionButton>

        {!spinning && wins.length > 0 ? (
          <div className="card space-y-1 p-3 text-sm">
            {wins.map((win) => (
              <div key={win.line} className="flex justify-between">
                <span className="text-ink-muted">
                  Line {win.line + 1} · {faces[win.symbol] ?? '?'} ×{win.matches}
                </span>
                <span className="font-semibold tabular">{win.multiplier}×</span>
              </div>
            ))}
          </div>
        ) : null}

        <PayTable rules={rules} faces={faces} />

        {grid && !spinning ? (
          <Outcome tone={multiplier > 0 ? 'win' : 'loss'}>
            {multiplier > 0
              ? `${wins.length} line${wins.length === 1 ? '' : 's'} paid — ${formatRupees(
                  result?.payout ?? '0',
                )} Rupees`
              : 'No line paid'}
          </Outcome>
        ) : null}
        {error ? <p className="text-sm font-semibold text-game-red">{error}</p> : null}
        <WinBurst token={celebrate?.token ?? null} big={celebrate?.big} />
      </div>
    </GameShell>
  );
}

/**
 * Where a cell rests before the first spin.
 *
 * A fixed arrangement rather than a random one, so the server and the browser cannot
 * render different reels on the same first paint, and so a refresh does not look like a
 * spin that happened. It is a picture of a machine at rest and nothing more.
 */
function restingSymbol(row: number, reel: number, symbols: number) {
  return (reel * 3 + row * 2 + 1) % symbols;
}

/** The published paytable, in multiples of the stake on a spin. */
function PayTable({ rules, faces }: { rules: SlotRules | null; faces: readonly string[] }) {
  const [open, setOpen] = useState(false);
  if (!rules) return null;

  // One column per payable run — three, four and five of a kind on a five-reel
  // machine, and only three on a three-reel one.
  const runs = Array.from(
    { length: rules.reels - rules.minMatch + 1 },
    (_, index) => rules.minMatch + index,
  );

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
              {runs.map((run) => (
                <th key={run} className="text-right font-semibold">
                  {run}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rules.paytable.map((pays, symbol) => (
              <tr key={symbol}>
                <td className="py-0.5 text-lg">{faces[symbol] ?? '?'}</td>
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

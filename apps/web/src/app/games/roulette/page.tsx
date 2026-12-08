'use client';

import { useMemo, useState } from 'react';
import { chipsWithin } from '@/lib/stake';
import { BetPanelSkeleton } from '@/components/skeleton';
import { useAuth } from '@/lib/auth-context';
import { useOriginals } from '@/lib/use-originals';
import { formatRupees } from '@/lib/format';
import { GameBoard } from '@/components/game-board';
import { GameShell } from '@/components/game-shell';
import { ActionButton } from '@/components/spinner';
import { WinBurst } from '@/components/win-burst';
import { Outcome, Stat } from '@/components/ui';

type ChipType = 'STRAIGHT' | 'RED' | 'BLACK' | 'ODD' | 'EVEN' | 'LOW' | 'HIGH' | 'DOZEN' | 'COLUMN';

interface Chip {
  type: ChipType;
  selection?: number;
  amount: bigint;
}

const RED = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
const NUMBERS = Array.from({ length: 36 }, (_, i) => i + 1);

const OUTSIDE: Array<{ label: string; type: ChipType; selection?: number; pays: string }> = [
  { label: '1st 12', type: 'DOZEN', selection: 1, pays: '3×' },
  { label: '2nd 12', type: 'DOZEN', selection: 2, pays: '3×' },
  { label: '3rd 12', type: 'DOZEN', selection: 3, pays: '3×' },
  { label: '1–18', type: 'LOW', pays: '2×' },
  { label: 'Even', type: 'EVEN', pays: '2×' },
  { label: 'Red', type: 'RED', pays: '2×' },
  { label: 'Black', type: 'BLACK', pays: '2×' },
  { label: 'Odd', type: 'ODD', pays: '2×' },
  { label: '19–36', type: 'HIGH', pays: '2×' },
];

const COLUMNS = [1, 2, 3];

function chipKey(chip: { type: ChipType; selection?: number }): string {
  return `${chip.type}:${chip.selection ?? ''}`;
}

function chipLabel(chip: Chip): string {
  if (chip.type === 'STRAIGHT') return `Number ${chip.selection}`;
  if (chip.type === 'DOZEN') return `${['1st', '2nd', '3rd'][(chip.selection ?? 1) - 1]} dozen`;
  if (chip.type === 'COLUMN') return `Column ${chip.selection}`;
  if (chip.type === 'LOW') return '1–18';
  if (chip.type === 'HIGH') return '19–36';
  return chip.type.charAt(0) + chip.type.slice(1).toLowerCase();
}

export default function RoulettePage() {
  const { player } = useAuth();
  const { rules, result, error, rulesError, retryRules, busy, play, celebrate } =
    useOriginals('roulette');
  const [chosenSize, setChosenSize] = useState<bigint | null>(null);
  const [chips, setChips] = useState<Chip[]>([]);

  // Each chip on the board is its own bet and is checked against the minimum on its
  // own, so the sizes offered have to start at the minimum rather than at a round
  // number. Offering less is offering a spin the server will refuse.
  const sizes = useMemo(
    () => (rules ? chipsWithin(BigInt(rules.minBet), BigInt(rules.maxBet)) : []),
    [rules],
  );
  // Empty until the limits arrive, which is also what keeps the board inert: there is
  // no honest chip to place before the server has said what a chip may be worth.
  const chipSize =
    chosenSize !== null && sizes.includes(chosenSize) ? chosenSize : (sizes[0] ?? 0n);

  const total = chips.reduce((sum, chip) => sum + chip.amount, 0n);
  const maxBets = rules?.maxBets ?? 12;
  const pocket = result?.outcome.pocket as number | undefined;
  const won = (result?.outcome.won as boolean[] | undefined) ?? [];
  const settled = (result?.params as { bets?: Array<{ type: ChipType; selection: number | null }> })
    ?.bets;

  function stake(type: ChipType, selection?: number) {
    if (busy || chipSize === 0n) return;
    setChips((current) => {
      const key = chipKey({ type, selection });
      const existing = current.find((chip) => chipKey(chip) === key);
      if (existing) {
        return current.map((chip) =>
          chipKey(chip) === key ? { ...chip, amount: chip.amount + chipSize } : chip,
        );
      }
      if (current.length >= maxBets) return current;
      return [...current, { type, selection, amount: chipSize }];
    });
  }

  function placed(type: ChipType, selection?: number): bigint {
    return chips.find((chip) => chipKey(chip) === chipKey({ type, selection }))?.amount ?? 0n;
  }

  async function spin() {
    if (chips.length === 0) return;
    const outcome = await play({
      bets: chips.map((chip) => ({
        type: chip.type,
        selection: chip.selection,
        amount: chip.amount.toString(),
      })),
    });
    if (outcome) setChips([]);
  }

  return (
    <GameShell
      game="roulette"
      title="Palm Roulette"
      subtitle="One zero, thirty-six numbers, and every bet priced off the same wheel."
    >
      <div className="space-y-4">
        <GameBoard game="roulette" className="grid place-items-center gap-2 p-5">
          <div
            className={`grid h-24 w-24 place-items-center rounded-full text-4xl font-extrabold text-white shadow-card ${
              pocket === undefined
                ? 'bg-surface-sunken text-ink-muted'
                : pocket === 0
                  ? 'bg-game-green'
                  : RED.has(pocket)
                    ? 'bg-game-red'
                    : 'bg-slate-900'
            }`}
          >
            {pocket ?? '—'}
          </div>
          <p className="text-xs text-ink-muted">
            {pocket === undefined
              ? 'Place your chips below'
              : pocket === 0
                ? 'Zero — outside bets lose'
                : `${RED.has(pocket) ? 'Red' : 'Black'} · ${pocket % 2 === 0 ? 'even' : 'odd'} · ${
                    pocket <= 18 ? '1–18' : '19–36'
                  }`}
          </p>
        </GameBoard>

        {/* Where the chips go. Zero sits across the top, the numbers run down in threes
            and each of the three columns can be backed on its own. */}
        <div className="space-y-2">
          <button
            type="button"
            onClick={() => stake('STRAIGHT', 0)}
            className={`w-full rounded-lg bg-game-green/80 py-2.5 text-sm font-bold text-white ${
              placed('STRAIGHT', 0) > 0n ? 'ring-2 ring-white' : ''
            }`}
          >
            0 {placed('STRAIGHT', 0) > 0n ? `· ${formatRupees(placed('STRAIGHT', 0))}` : ''}
          </button>

          <div className="grid grid-cols-3 gap-1.5">
            {NUMBERS.map((number) => {
              const on = placed('STRAIGHT', number);
              return (
                <button
                  key={number}
                  type="button"
                  onClick={() => stake('STRAIGHT', number)}
                  className={`relative rounded-md py-2 text-sm font-bold text-white ${
                    RED.has(number) ? 'bg-game-red/85' : 'bg-slate-900/85'
                  } ${on > 0n ? 'ring-2 ring-game-gold' : ''}`}
                >
                  {number}
                  {on > 0n ? (
                    <span className="absolute -right-1 -top-1 rounded-full bg-game-gold px-1 text-[9px] font-extrabold text-slate-900">
                      {formatRupees(on)}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-3 gap-1.5">
            {COLUMNS.map((column) => (
              <button
                key={column}
                type="button"
                onClick={() => stake('COLUMN', column)}
                className={`rounded-md border border-line bg-surface-raised py-2 text-xs font-bold ${
                  placed('COLUMN', column) > 0n ? 'ring-2 ring-game-gold' : ''
                }`}
              >
                Column {column} · 3×
              </button>
            ))}
          </div>

          <div className="grid grid-cols-3 gap-1.5">
            {OUTSIDE.map((bet) => {
              const on = placed(bet.type, bet.selection);
              return (
                <button
                  key={`${bet.type}${bet.selection ?? ''}`}
                  type="button"
                  onClick={() => stake(bet.type, bet.selection)}
                  className={`rounded-md border border-line bg-surface-raised py-2 text-xs font-bold ${
                    on > 0n ? 'ring-2 ring-game-gold' : ''
                  }`}
                >
                  {bet.label} · {bet.pays}
                  {on > 0n ? (
                    <span className="block text-[10px] font-semibold text-ink-muted">
                      {formatRupees(on)}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>

        {sizes.length === 0 ? (
          <BetPanelSkeleton error={rulesError} onRetry={() => void retryRules()} />
        ) : (
          <div className="card p-3">
            <p className="label-muted">Chip size</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {sizes.map((size) => (
                <button
                  key={size.toString()}
                  type="button"
                  onClick={() => setChosenSize(size)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold ${
                    chipSize === size
                      ? 'bg-brand text-white'
                      : 'border border-line bg-surface-sunken text-ink-muted'
                  }`}
                >
                  {formatRupees(size)}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="grid grid-cols-3 gap-3">
          <Stat label="Chips" value={`${chips.length}/${maxBets}`} />
          <Stat label="Staked" value={formatRupees(total)} />
          <Stat label="Balance" value={formatRupees(player?.balance ?? '0')} />
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setChips([])}
            className="btn-secondary px-5 py-3 text-sm text-ink-muted"
          >
            Clear
          </button>
          <ActionButton
            busy={busy}
            disabled={chips.length === 0}
            onClick={() => void spin()}
            className="btn-primary flex-1 py-3"
          >
            Spin {formatRupees(total)}
          </ActionButton>
        </div>

        {settled && pocket !== undefined ? (
          <div className="card space-y-1 p-3 text-sm">
            {settled.map((bet, index) => (
              <div key={`${bet.type}${bet.selection ?? ''}`} className="flex justify-between">
                <span className="text-ink-muted">
                  {chipLabel({ type: bet.type, selection: bet.selection ?? undefined, amount: 0n })}
                </span>
                <span
                  className={`font-semibold ${won[index] ? 'text-game-green' : 'text-ink-muted'}`}
                >
                  {won[index] ? 'won' : 'lost'}
                </span>
              </div>
            ))}
          </div>
        ) : null}

        {pocket !== undefined ? (
          <Outcome tone={BigInt(result?.payout ?? '0') > 0n ? 'win' : 'loss'}>
            {BigInt(result?.payout ?? '0') > 0n
              ? `Number ${pocket} — won ${formatRupees(result?.payout ?? '0')}`
              : `Number ${pocket} — nothing on the table`}
          </Outcome>
        ) : null}
        {error ? <p className="text-sm font-semibold text-game-red">{error}</p> : null}
        <WinBurst token={celebrate?.token ?? null} big={celebrate?.big} />
      </div>
    </GameShell>
  );
}

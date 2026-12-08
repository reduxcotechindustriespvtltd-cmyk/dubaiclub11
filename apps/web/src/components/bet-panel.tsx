'use client';

import { useMemo, useState } from 'react';
import type { ColourPick } from '@gamezone/game-math';
import { play as sound } from '@/lib/feedback';
import { formatRupees } from '@/lib/format';
import { chipsWithin } from '@/lib/stake';

const MULTIPLIERS = [1n, 5n, 10n, 100n];

export interface BetPanelProps {
  disabled: boolean;
  balance: string;
  minBet: string;
  maxBet: string;
  onPlace: (pick: ColourPick, amount: bigint) => Promise<void>;
}

export function BetPanel({ disabled, balance, minBet, maxBet, onPlace }: BetPanelProps) {
  const [chosen, setChosen] = useState<bigint | null>(null);
  const [multiplier, setMultiplier] = useState<bigint>(1n);
  const [pending, setPending] = useState<ColourPick | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [placed, setPlaced] = useState<ColourPick | null>(null);

  const min = BigInt(minBet);
  const max = BigInt(maxBet);
  const available = BigInt(balance);

  const chips = useMemo(() => chipsWithin(min, max), [min, max]);
  // Derived rather than stored, so a chip that stops being offered — the limits are
  // configured per game and arrive after the first render — cannot leave the panel
  // sitting on a stake the server will refuse. Falling back to the cheapest chip is
  // what a player would do anyway when the one they picked disappears.
  const chip = chosen !== null && chips.includes(chosen) ? chosen : chips[0];
  const amount = chip * multiplier;

  // Every one of these is re-checked on the server; this only saves a round trip.
  const problem =
    amount < min
      ? `Minimum bet is ${formatRupees(min)}`
      : amount > max
        ? `Maximum bet is ${formatRupees(max)}`
        : amount > available
          ? 'Not enough Rupees'
          : null;

  async function place(pick: ColourPick) {
    if (disabled || problem) return;
    setPending(pick);
    setError(null);
    try {
      await onPlace(pick, amount);
      sound('bet');
      setPlaced(pick);
      setTimeout(() => setPlaced(null), 1200);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not place that bet');
    } finally {
      setPending(null);
    }
  }

  return (
    <section className="space-y-3 px-4 py-4">
      <div className="grid grid-cols-3 gap-2">
        <BetButton
          colour="bg-game-green"
          label="Green"
          sub="2x / 1.5x"
          onClick={() => place('GREEN')}
          busy={pending === 'GREEN'}
          done={placed === 'GREEN'}
          disabled={disabled}
        />
        <BetButton
          colour="bg-game-violet"
          label="Violet"
          sub="4.5x"
          onClick={() => place('VIOLET')}
          busy={pending === 'VIOLET'}
          done={placed === 'VIOLET'}
          disabled={disabled}
        />
        <BetButton
          colour="bg-game-red"
          label="Red"
          sub="2x / 1.5x"
          onClick={() => place('RED')}
          busy={pending === 'RED'}
          done={placed === 'RED'}
          disabled={disabled}
        />
      </div>

      <div className="grid grid-cols-5 gap-2">
        {Array.from({ length: 10 }, (_, digit) => (
          <button
            key={digit}
            type="button"
            disabled={disabled}
            onClick={() => place(String(digit) as ColourPick)}
            className={`rounded-lg border py-3 text-base font-bold transition-colors disabled:opacity-40 ${
              placed === String(digit)
                ? 'border-brand bg-brand text-white'
                : 'border-line bg-surface-raised hover:bg-surface-sunken'
            }`}
          >
            {digit}
          </button>
        ))}
      </div>
      <p className="text-center text-[11px] text-ink-muted">Any exact number pays 9×</p>

      <div className="grid grid-cols-2 gap-2">
        <BetButton
          colour="bg-game-red"
          label="Small"
          sub="0-4 · 1.96x"
          onClick={() => place('SMALL')}
          busy={pending === 'SMALL'}
          done={placed === 'SMALL'}
          disabled={disabled}
        />
        <BetButton
          colour="bg-game-green"
          label="Big"
          sub="5-9 · 1.96x"
          onClick={() => place('BIG')}
          busy={pending === 'BIG'}
          done={placed === 'BIG'}
          disabled={disabled}
        />
      </div>

      <div className="card p-3">
        <div className="mb-2 flex items-center justify-between text-sm">
          <span className="text-ink-muted">Bet amount</span>
          <span className="font-bold tabular">{formatRupees(amount)} Rupees</span>
        </div>

        <div className="rail mb-2">
          {chips.map((value) => (
            <button
              key={value.toString()}
              type="button"
              onClick={() => setChosen(value)}
              className={`chip ${chip === value ? 'chip-on' : ''}`}
            >
              {formatRupees(value)}
            </button>
          ))}
        </div>

        <div className="segmented">
          {MULTIPLIERS.map((value) => (
            <button
              key={value.toString()}
              type="button"
              onClick={() => setMultiplier(value)}
              className={`segment ${multiplier === value ? 'segment-on' : ''}`}
            >
              x{value.toString()}
            </button>
          ))}
        </div>
      </div>

      {problem ? <p className="text-sm font-semibold text-game-red">{problem}</p> : null}
      {error ? <p className="text-sm font-semibold text-game-red">{error}</p> : null}
    </section>
  );
}

function BetButton({
  colour,
  label,
  sub,
  onClick,
  busy,
  done,
  disabled,
}: {
  colour: string;
  label: string;
  sub: string;
  onClick: () => void;
  busy: boolean;
  done: boolean;
  disabled: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled || busy}
      className={`rounded-xl ${colour} border-b-[3px] border-black/25 px-3 py-3 text-white transition-transform active:translate-y-px active:border-b disabled:opacity-40 ${
        done ? 'ring-2 ring-white/70' : ''
      }`}
    >
      <span className="block text-sm font-bold">{busy ? '…' : label}</span>
      <span className="block text-[11px] opacity-90">{sub}</span>
    </button>
  );
}

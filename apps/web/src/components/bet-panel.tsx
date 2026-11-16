'use client';

import { useState } from 'react';
import type { ColourPick } from '@gamezone/game-math';
import { formatCoins } from '@/lib/format';

const CHIPS = [10n, 50n, 100n, 500n, 1_000n];
const MULTIPLIERS = [1n, 5n, 10n, 100n];

export interface BetPanelProps {
  disabled: boolean;
  balance: string;
  minBet: string;
  maxBet: string;
  onPlace: (pick: ColourPick, amount: bigint) => Promise<void>;
}

export function BetPanel({ disabled, balance, minBet, maxBet, onPlace }: BetPanelProps) {
  const [chip, setChip] = useState<bigint>(10n);
  const [multiplier, setMultiplier] = useState<bigint>(1n);
  const [pending, setPending] = useState<ColourPick | null>(null);
  const [error, setError] = useState<string | null>(null);

  const amount = chip * multiplier;
  const min = BigInt(minBet);
  const max = BigInt(maxBet);
  const available = BigInt(balance);

  // Every one of these is re-checked on the server; this only saves a round trip.
  const problem =
    amount < min
      ? `Minimum bet is ${formatCoins(min)}`
      : amount > max
        ? `Maximum bet is ${formatCoins(max)}`
        : amount > available
          ? 'Not enough coins'
          : null;

  async function place(pick: ColourPick) {
    if (disabled || problem) return;
    setPending(pick);
    setError(null);
    try {
      await onPlace(pick, amount);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not place that bet');
    } finally {
      setPending(null);
    }
  }

  return (
    <section className="space-y-3 px-4 py-4">
      <div className="grid grid-cols-3 gap-2">
        <BetButton colour="bg-game-green" label="Green" sub="2x / 1.5x" onClick={() => place('GREEN')} busy={pending === 'GREEN'} disabled={disabled} />
        <BetButton colour="bg-game-violet" label="Violet" sub="4.5x" onClick={() => place('VIOLET')} busy={pending === 'VIOLET'} disabled={disabled} />
        <BetButton colour="bg-game-red" label="Red" sub="2x / 1.5x" onClick={() => place('RED')} busy={pending === 'RED'} disabled={disabled} />
      </div>

      <div className="grid grid-cols-5 gap-2">
        {Array.from({ length: 10 }, (_, digit) => (
          <button
            key={digit}
            type="button"
            disabled={disabled}
            onClick={() => place(String(digit) as ColourPick)}
            className="rounded-lg bg-surface-raised py-2.5 text-base font-bold disabled:opacity-40"
          >
            {digit}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-2">
        <BetButton colour="bg-game-red" label="Small" sub="0-4 · 1.96x" onClick={() => place('SMALL')} busy={pending === 'SMALL'} disabled={disabled} />
        <BetButton colour="bg-game-green" label="Big" sub="5-9 · 1.96x" onClick={() => place('BIG')} busy={pending === 'BIG'} disabled={disabled} />
      </div>

      <div className="rounded-xl bg-surface-raised p-3">
        <div className="mb-2 flex items-center justify-between text-sm">
          <span className="text-ink-muted">Bet amount</span>
          <span className="font-semibold tabular">{formatCoins(amount)} coins</span>
        </div>

        <div className="mb-2 flex gap-2 overflow-x-auto">
          {CHIPS.map((value) => (
            <button
              key={value.toString()}
              type="button"
              onClick={() => setChip(value)}
              className={`shrink-0 rounded-full px-3 py-1.5 text-sm font-semibold ${
                chip === value ? 'bg-game-violet text-white' : 'bg-surface-sunken text-ink-muted'
              }`}
            >
              {formatCoins(value)}
            </button>
          ))}
        </div>

        <div className="flex gap-2">
          {MULTIPLIERS.map((value) => (
            <button
              key={value.toString()}
              type="button"
              onClick={() => setMultiplier(value)}
              className={`flex-1 rounded-lg py-1.5 text-sm font-semibold ${
                multiplier === value ? 'bg-game-violet text-white' : 'bg-surface-sunken text-ink-muted'
              }`}
            >
              x{value.toString()}
            </button>
          ))}
        </div>
      </div>

      {problem ? <p className="text-sm text-game-red">{problem}</p> : null}
      {error ? <p className="text-sm text-game-red">{error}</p> : null}
    </section>
  );
}

function BetButton({
  colour,
  label,
  sub,
  onClick,
  busy,
  disabled,
}: {
  colour: string;
  label: string;
  sub: string;
  onClick: () => void;
  busy: boolean;
  disabled: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled || busy}
      className={`${colour} rounded-xl px-3 py-3 text-white disabled:opacity-40`}
    >
      <span className="block text-sm font-bold">{busy ? '…' : label}</span>
      <span className="block text-[11px] opacity-90">{sub}</span>
    </button>
  );
}

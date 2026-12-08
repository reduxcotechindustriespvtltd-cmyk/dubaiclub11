'use client';

import { useEffect } from 'react';

import { formatRupees } from '@/lib/format';
import { chipsWithin, clampStake } from '@/lib/stake';

/** Shared stake picker. Every limit it enforces is re-checked on the server. */
export function BetAmount({
  amount,
  onChange,
  balance,
  minBet,
  maxBet,
}: {
  amount: bigint;
  onChange: (amount: bigint) => void;
  balance: string;
  minBet: string;
  maxBet: string;
}) {
  const min = BigInt(minBet);
  const max = BigInt(maxBet);
  const available = BigInt(balance);
  const chips = chipsWithin(min, max);

  // The limits arrive from the server after the first render, so the stake a page
  // opened with can turn out to be below the minimum. Pulling it back here fixes
  // every game at once rather than asking fifteen pages to each guess the right
  // opening number. It settles in one pass: clamping an in-range stake is a no-op.
  useEffect(() => {
    const inside = clampStake(amount, min, max);
    if (inside !== amount) onChange(inside);
  }, [amount, min, max, onChange]);

  return (
    <div className="card p-3">
      <div className="mb-2.5 flex items-baseline justify-between">
        <span className="label-muted">Bet amount</span>
        <span className="text-lg font-bold tabular">{formatRupees(amount)}</span>
      </div>

      <div className="rail mb-2">
        {chips.map((chip) => (
          <button
            key={chip.toString()}
            type="button"
            onClick={() => onChange(chip)}
            className={`chip ${amount === chip ? 'chip-on' : ''}`}
          >
            {formatRupees(chip)}
          </button>
        ))}
      </div>

      <div className="segmented">
        <button
          type="button"
          onClick={() => onChange(amount / 2n < min ? min : amount / 2n)}
          className="segment"
        >
          ½
        </button>
        <button
          type="button"
          onClick={() => onChange(amount * 2n > max ? max : amount * 2n)}
          className="segment"
        >
          2×
        </button>
        <button
          type="button"
          onClick={() => onChange(available > max ? max : available < min ? min : available)}
          className="segment"
        >
          Max
        </button>
      </div>
    </div>
  );
}

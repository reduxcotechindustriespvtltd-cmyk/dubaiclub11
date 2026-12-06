'use client';

import { formatRupees } from '@/lib/format';

/**
 * The stakes the brief asks to be offered, from 200 up, with the small ones kept.
 * Dropping those would leave a player who has just taken the 50-coin top-up with no
 * chip they can afford, and the minimum bet is 10.
 *
 * These are only presets. The row hides any chip outside the configured limits rather
 * than offering a bet the server will refuse, and the limits are set per game in the
 * admin panel.
 */
const CHIPS = [
  10n,
  50n,
  100n,
  200n,
  300n,
  400n,
  500n,
  1_000n,
  1_500n,
  2_000n,
  5_000n,
  10_000n,
];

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

  return (
    <div className="card p-3">
      <div className="mb-2.5 flex items-baseline justify-between">
        <span className="label-muted">Bet amount</span>
        <span className="text-lg font-bold tabular">{formatRupees(amount)}</span>
      </div>

      <div className="rail mb-2">
        {CHIPS.filter((chip) => chip >= min && chip <= max).map((chip) => (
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

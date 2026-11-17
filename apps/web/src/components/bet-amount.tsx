'use client';

import { formatCoins } from '@/lib/format';

const CHIPS = [10n, 50n, 100n, 500n, 1_000n];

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
        <span className="text-lg font-bold tabular">{formatCoins(amount)}</span>
      </div>

      <div className="rail mb-2">
        {CHIPS.map((chip) => (
          <button
            key={chip.toString()}
            type="button"
            onClick={() => onChange(chip)}
            className={`chip ${amount === chip ? 'chip-on' : ''}`}
          >
            {formatCoins(chip)}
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

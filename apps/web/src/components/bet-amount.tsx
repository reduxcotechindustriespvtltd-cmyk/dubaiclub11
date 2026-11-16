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
    <div className="rounded-xl bg-surface-raised p-3">
      <div className="mb-2 flex items-center justify-between text-sm">
        <span className="text-ink-muted">Bet amount</span>
        <span className="font-semibold tabular">{formatCoins(amount)}</span>
      </div>

      <div className="mb-2 flex gap-2 overflow-x-auto">
        {CHIPS.map((chip) => (
          <button
            key={chip.toString()}
            type="button"
            onClick={() => onChange(chip)}
            className={`shrink-0 rounded-full px-3 py-1.5 text-sm font-semibold ${
              amount === chip ? 'bg-game-violet text-white' : 'bg-surface-sunken text-ink-muted'
            }`}
          >
            {formatCoins(chip)}
          </button>
        ))}
      </div>

      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => onChange(amount / 2n < min ? min : amount / 2n)}
          className="flex-1 rounded-lg bg-surface-sunken py-1.5 text-sm font-semibold text-ink-muted"
        >
          ½
        </button>
        <button
          type="button"
          onClick={() => onChange(amount * 2n > max ? max : amount * 2n)}
          className="flex-1 rounded-lg bg-surface-sunken py-1.5 text-sm font-semibold text-ink-muted"
        >
          2×
        </button>
        <button
          type="button"
          onClick={() => onChange(available > max ? max : available < min ? min : available)}
          className="flex-1 rounded-lg bg-surface-sunken py-1.5 text-sm font-semibold text-ink-muted"
        >
          Max
        </button>
      </div>
    </div>
  );
}

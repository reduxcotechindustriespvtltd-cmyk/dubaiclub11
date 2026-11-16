'use client';

import { useCallback, useEffect, useState } from 'react';
import { COIN_NOTICE } from '@gamezone/shared';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { formatCoins, formatWait } from '@/lib/format';

interface WalletSummary {
  balance: string;
  dailyRewardAvailableAt: string | null;
  faucetAvailableAt: string | null;
  faucetBlockedByBalance: boolean;
}

interface Entry {
  id: string;
  type: string;
  amount: string;
  balanceAfter: string;
  ref: string | null;
  reason: string | null;
  createdAt: string;
}

const LABEL: Record<string, string> = {
  SIGNUP_BONUS: 'Welcome bonus',
  DAILY_BONUS: 'Daily reward',
  FAUCET: 'Free top-up',
  MISSION: 'Mission reward',
  REFERRAL: 'Referral reward',
  BET: 'Bet',
  WIN: 'Win',
  REFUND: 'Refund',
  ADMIN_ADJUST: 'Adjustment',
};

export default function WalletPage() {
  const { player, setBalance } = useAuth();
  const [summary, setSummary] = useState<WalletSummary | null>(null);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [wallet, history] = await Promise.all([
      api<WalletSummary>('/wallet'),
      api<{ entries: Entry[] }>('/wallet/history?take=50'),
    ]);
    setSummary(wallet);
    setEntries(history.entries);
    setBalance(wallet.balance);
  }, [setBalance]);

  useEffect(() => {
    if (player) void load();
  }, [player, load]);

  async function claim(kind: 'daily' | 'faucet') {
    setMessage(null);
    try {
      const result = await api<{ amount: string }>(`/wallet/${kind}`, { method: 'POST' });
      setMessage(`+${formatCoins(result.amount)} coins`);
      await load();
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : 'Could not claim that');
    }
  }

  if (!player) {
    return <p className="px-4 py-6 text-sm text-ink-muted">Sign in to see your coins.</p>;
  }

  return (
    <div className="space-y-5 px-4 py-4">
      <section className="rounded-2xl bg-surface-raised p-5 text-center">
        <p className="text-sm text-ink-muted">Your coins</p>
        <p data-testid="wallet-balance" className="text-4xl font-bold tabular">
          {formatCoins(player.balance)}
        </p>
        <p className="mt-2 text-[11px] leading-relaxed text-ink-muted">{COIN_NOTICE}</p>
      </section>

      <section className="grid grid-cols-2 gap-3">
        <ClaimCard
          title="Daily reward"
          availableAt={summary?.dailyRewardAvailableAt ?? null}
          blockedReason={null}
          onClaim={() => claim('daily')}
        />
        <ClaimCard
          title="Free top-up"
          availableAt={summary?.faucetAvailableAt ?? null}
          blockedReason={
            summary?.faucetBlockedByBalance ? 'Available when you drop below 100 coins' : null
          }
          onClaim={() => claim('faucet')}
        />
      </section>

      {message ? <p className="text-center text-sm">{message}</p> : null}

      <section>
        <h2 className="mb-2 text-sm font-semibold text-ink-muted">Coin history</h2>
        <ul className="divide-y divide-line rounded-xl bg-surface-raised">
          {entries.map((entry) => {
            const positive = !entry.amount.startsWith('-');
            return (
              <li key={entry.id} className="flex items-center justify-between gap-3 px-3 py-2.5 text-sm">
                <div className="min-w-0">
                  <p className="font-medium">{LABEL[entry.type] ?? entry.type}</p>
                  <p className="truncate text-[11px] text-ink-muted">
                    {entry.reason ?? entry.ref ?? ''} · {new Date(entry.createdAt).toLocaleString()}
                  </p>
                </div>
                <div className="shrink-0 text-right tabular">
                  <p className={positive ? 'font-semibold text-game-green' : ''}>
                    {positive ? '+' : ''}
                    {formatCoins(entry.amount)}
                  </p>
                  <p className="text-[11px] text-ink-muted">{formatCoins(entry.balanceAfter)}</p>
                </div>
              </li>
            );
          })}
        </ul>
        {entries.length === 0 ? (
          <p className="px-3 py-3 text-sm text-ink-muted">No coin movements yet.</p>
        ) : null}
      </section>
    </div>
  );
}

function ClaimCard({
  title,
  availableAt,
  blockedReason,
  onClaim,
}: {
  title: string;
  availableAt: string | null;
  blockedReason: string | null;
  onClaim: () => void;
}) {
  const [remaining, setRemaining] = useState(0);

  useEffect(() => {
    if (!availableAt) {
      setRemaining(0);
      return;
    }
    const target = new Date(availableAt).getTime();
    const tick = () => setRemaining(target - Date.now());
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [availableAt]);

  const waiting = remaining > 0;
  const disabled = waiting || blockedReason !== null;

  return (
    <div className="rounded-xl bg-surface-raised p-4">
      <p className="text-sm font-semibold">{title}</p>
      <p className="mt-1 min-h-8 text-[11px] text-ink-muted">
        {blockedReason ?? (waiting ? `Ready in ${formatWait(remaining)}` : 'Ready to claim')}
      </p>
      <button
        type="button"
        onClick={onClaim}
        disabled={disabled}
        className="mt-2 w-full rounded-full bg-game-violet py-2 text-sm font-semibold text-white disabled:opacity-40"
      >
        Claim
      </button>
    </div>
  );
}

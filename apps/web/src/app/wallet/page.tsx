'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Gift,
  History,
  Target,
  Trophy,
  Wallet as WalletIcon,
} from 'lucide-react';
import { COIN_NOTICE, type WalletSummary } from '@gamezone/shared';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { play } from '@/lib/feedback';
import { formatRupees, formatWait } from '@/lib/format';
import { useAuthSheet } from '@/components/auth-sheet';
import { Donut, GradientHeader, IconTile } from '@/components/gradient-header';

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
  DEPOSIT: 'Deposit',
  CASHBACK: 'Deposit cashback',
  BOOST: 'Welcome boost',
};

/** Where Rupees came from, as opposed to what was staked and won playing. */
const GIVEN = new Set([
  'SIGNUP_BONUS',
  'DAILY_BONUS',
  'FAUCET',
  'MISSION',
  'REFERRAL',
  'CASHBACK',
  'BOOST',
]);

export default function WalletPage() {
  const { player, loading, setBalance } = useAuth();
  const router = useRouter();
  const { openLogin } = useAuthSheet();
  const [summary, setSummary] = useState<WalletSummary | null>(null);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [deposited, setDeposited] = useState<string | null>(null);

  /**
   * The reference of a deposit just submitted, if that is how this page was reached.
   *
   * Read from the address bar rather than passed through state, so the message is
   * still there after a refresh and the two pages share nothing. The parameter is
   * then taken out of the URL: the news is worth telling once, not every time
   * somebody returns to this page from their history.
   */
  useEffect(() => {
    const utr = new URLSearchParams(window.location.search).get('deposited');
    if (!utr) return;
    setDeposited(utr);
    window.history.replaceState(null, '', '/wallet');
  }, []);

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
    // Keyed on the player's id, not the player object: the object is replaced whenever
    // the balance changes, and depending on it would reload on every coin that moves.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [player?.id, load]);

  useEffect(() => {
    if (!loading && !player) openLogin('/wallet', 'your wallet', 'area');
  }, [loading, player, openLogin]);

  async function claim(kind: 'daily' | 'faucet') {
    setMessage(null);
    try {
      const result = await api<{ amount: string }>(`/wallet/${kind}`, { method: 'POST' });
      play('win');
      setMessage(`+${formatRupees(result.amount)} Rupees`);
      await load();
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : 'Could not claim that');
    }
  }

  if (!player) {
    return (
      <div className="px-4 py-10 text-center">
        <p className="text-sm text-ink-muted">Your Rupees live behind a sign-in.</p>
      </div>
    );
  }

  // Where this balance came from, measured from the ledger rather than guessed.
  const given = sum(entries.filter((entry) => GIVEN.has(entry.type)));
  const won = sum(entries.filter((entry) => entry.type === 'WIN' || entry.type === 'REFUND'));
  const total = given + won;

  const dailyReady = !summary?.dailyRewardAvailableAt;
  const faucetReady = !summary?.faucetAvailableAt && !summary?.faucetBlockedByBalance;

  return (
    <div className="min-h-dvh">
      {/* The wallet is reached from the tab bar and from its own sub-screens, so
          router.back() bounces between them: wallet -> withdraw -> back -> wallet ->
          back -> withdraw. Home is the one place "back" from the wallet always means. */}
      <GradientHeader title="Wallet" onBack={() => router.push('/')}>
        <div className="pt-4 text-center">
          <WalletIcon className="mx-auto h-9 w-9 opacity-90" />
          <p data-testid="wallet-balance" className="mt-2 text-4xl font-extrabold tabular">
            {formatRupees(player.balance)}
          </p>
          <p className="text-sm text-white/85">Total Rupees</p>

          <div className="mt-5 grid grid-cols-2 divide-x divide-white/25">
            <div>
              <p className="text-xl font-bold tabular">{formatRupees(String(given))}</p>
              <p className="text-[13px] text-white/80">Given to you, free</p>
            </div>
            <div>
              <p className="text-xl font-bold tabular">{formatRupees(String(won))}</p>
              <p className="text-[13px] text-white/80">Won playing</p>
            </div>
          </div>
        </div>
      </GradientHeader>

      <div className="space-y-4 px-4 pb-24 pt-4">
        {deposited ? (
          <section
            role="status"
            className="rounded-2xl border border-game-green/40 bg-game-green/10 p-4"
          >
            <p className="text-[15px] font-bold text-game-green">Transaction successful</p>
            <p className="mt-1 text-[13px] leading-snug text-ink-muted">
              Your wallet will be credited within 30 minutes, once UTR{' '}
              <span className="font-semibold text-ink">{deposited}</span> is checked against the
              bank. You can carry on playing in the meantime.
            </p>
          </section>
        ) : null}

        <section className="card p-5">
          <div className="flex justify-around">
            <Donut
              percent={total > 0 ? (given / total) * 100 : 0}
              colour="rgb(var(--brand))"
              value={formatRupees(String(given))}
              label="Free Rupees"
            />
            <Donut
              percent={total > 0 ? (won / total) * 100 : 0}
              colour="#16c784"
              value={formatRupees(String(won))}
              label="Winnings"
            />
          </div>
          <p className="mt-3 text-center text-[11px] leading-snug text-ink-muted">
            Of the Rupees that have reached this account, in the last {entries.length} movements.
          </p>

          <div className="mt-5 flex justify-around">
            <IconTile
              icon={<ArrowDownToLine className="h-7 w-7" />}
              label={'Deposit'}
              tone="from-[#34d399] to-[#059669]"
              href="/wallet/deposit"
            />
            <IconTile
              icon={<ArrowUpFromLine className="h-7 w-7" />}
              label={'Withdraw'}
              tone="from-[#60a5fa] to-[#2563eb]"
              href="/wallet/withdraw"
            />
            <IconTile
              icon={<Target className="h-7 w-7" />}
              label={'Missions'}
              tone="from-[#c084fc] to-[#9333ea]"
              href="/missions"
            />
            <IconTile
              icon={<History className="h-7 w-7" />}
              label={'Coin\nhistory'}
              tone="from-[#fbbf24] to-[#d97706]"
              href="#history"
            />
          </div>

          {message ? (
            <p className="mt-3 text-center text-sm font-bold text-brand">{message}</p>
          ) : null}
        </section>

        <section className="grid grid-cols-2 gap-3">
          <Link href="/leaderboard" className="card flex items-center gap-3 p-4">
            <Trophy className="h-7 w-7 text-brand" />
            <span className="text-sm font-bold">Leaderboard</span>
          </Link>
          <Link href="/profile/seeds" className="card flex items-center gap-3 p-4">
            <History className="h-7 w-7 text-brand" />
            <span className="text-sm font-bold">Seeds</span>
          </Link>
        </section>

        <section id="history">
          <h2 className="mb-2 flex items-center gap-2 text-[17px] font-extrabold">
            <History className="h-5 w-5 text-brand" />
            Coin history
          </h2>
          {entries.length === 0 ? (
            <p className="card p-4 text-sm text-ink-muted">No coin movements yet.</p>
          ) : (
            <ul className="card divide-y divide-line">
              {entries.map((entry) => {
                const positive = !entry.amount.startsWith('-');
                return (
                  <li
                    key={entry.id}
                    className="flex items-center justify-between gap-3 px-4 py-3 text-sm"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold">{LABEL[entry.type] ?? entry.type}</p>
                      <p className="truncate text-[11px] text-ink-muted">
                        {entry.reason ?? entry.ref ?? ''} ·{' '}
                        {new Date(entry.createdAt).toLocaleString()}
                      </p>
                    </div>
                    <div className="shrink-0 text-right tabular">
                      <p className={positive ? 'font-bold text-game-green' : 'font-semibold'}>
                        {positive ? '+' : ''}
                        {formatRupees(entry.amount)}
                      </p>
                      <p className="text-[11px] text-ink-muted">
                        {formatRupees(entry.balanceAfter)}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <p className="px-1 text-[11px] leading-relaxed text-ink-muted">{COIN_NOTICE}</p>
      </div>
    </div>
  );
}

function sum(entries: Entry[]): number {
  return entries.reduce((total, entry) => total + Number(entry.amount), 0);
}

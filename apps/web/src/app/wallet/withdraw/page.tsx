'use client';

// app/wallet/withdraw/page.tsx
// UPI payout: the player gives a UPI ID and an amount, capped at the Rupees they hold,
// and the request goes to the server for review. Nothing is deducted here — the balance
// only ever moves through a ledger entry the server writes.

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Check,
  CircleAlert,
  Clock,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Wallet,
  X,
} from 'lucide-react';
import { ApiError, api } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { useAuthSheet } from '@/components/auth-sheet';
import { GradientHeader } from '@/components/gradient-header';
import { CoinIcon } from '@/components/icons';
import { formatRupees } from '@/lib/format';
import { useBackTarget } from '@/lib/use-back-target';
import { MIN_WITHDRAW, WITHDRAW_LOCKED_MESSAGE, isValidUpiId } from '@/lib/upi';
import { useToast } from '@/components/toast';

type Claim = 'idle' | 'sending';

/** The figures offered as chips, in the order they are offered. Each clears the minimum. */
const PRESETS = [2000, 5000, 10000, 25000, 50000, 100000];

/** 2000 -> "2K", so the larger chips stay one short word wide. */
const short = (value: number) => (value >= 1000 ? `${value / 1000}K` : String(value));

/**
 * What the screen reports after the button is pressed. Each case states something that
 * actually happened — a request the server recorded, a channel the operator has closed,
 * or a request that genuinely failed to send. None of them is ever shown in place of
 * another, and none appears without the event behind it.
 */
type Outcome =
  | { kind: 'raised'; etaMinHours: number; etaMaxHours: number }
  | { kind: 'closed' }
  | { kind: 'failed'; reason?: string };

/** Set in the admin panel, read before the button is offered. */
interface WithdrawalSettings {
  open: boolean;
  etaMinHours: number;
  etaMaxHours: number;
}

export default function WithdrawPage() {
  const { player, loading, refreshPlayer } = useAuth();
  const { openLogin } = useAuthSheet();
  const router = useRouter();

  const [upiId, setUpiId] = useState('');
  const [amount, setAmount] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [claim, setClaim] = useState<Claim>('idle');
  const [settings, setSettings] = useState<WithdrawalSettings | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const { toast } = useToast();
  const back = useBackTarget('/wallet');

  useEffect(() => {
    if (!loading && !player) openLogin('/wallet/withdraw', 'withdrawing', 'area');
  }, [loading, player, openLogin]);

  // Whether the channel is open, and the window to quote. Settings that cannot be read
  // leave the screen as it is rather than guessing in either direction.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const read = await api<WithdrawalSettings>('/content/withdrawal');
        if (!cancelled) setSettings(read);
      } catch {
        if (!cancelled) setSettings(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Rupees are integers held as strings end to end. The cap is compared as a number only
  // here, where the figure is small and well inside a safe integer.
  const available = Number(player?.balance ?? '0');
  const value = Number(amount.replace(/[^\d]/g, '')) || 0;

  const idValid = isValidUpiId(upiId);
  const tooLow = value > 0 && value < MIN_WITHDRAW;
  const tooHigh = value > available;

  async function reloadBalance() {
    setRefreshing(true);
    try {
      await refreshPlayer();
    } catch {
      // The card keeps the figure it had; a failed reload is not worth a dialog.
    } finally {
      setRefreshing(false);
    }
  }

  async function submit() {
    if (!player || claim === 'sending') return;

    // Checked in the order a player fills the form in, so the banner names the first
    // thing standing in their way rather than whichever test happens to run first.
    if (!idValid) {
      toast('Enter the UPI ID the Rupees should be paid to.', 'warn');
      return;
    }
    if (value <= 0) {
      toast('Choose how much to withdraw.', 'warn');
      return;
    }
    if (available < MIN_WITHDRAW) {
      toast(
        `${WITHDRAW_LOCKED_MESSAGE} Withdrawals open at ${formatRupees(String(MIN_WITHDRAW))} — you hold ${formatRupees(String(available))}.`,
        'warn',
      );
      return;
    }
    if (value < MIN_WITHDRAW) {
      toast(`The smallest withdrawal is ${formatRupees(String(MIN_WITHDRAW))}.`, 'warn');
      return;
    }
    if (tooHigh) {
      toast('That is more than you hold. Withdraw your balance or less.', 'warn');
      return;
    }

    // Closed is a decision the operator took, so it is reported as one rather than
    // dressed up as a failure on the player's side.
    if (settings && !settings.open) {
      setOutcome({ kind: 'closed' });
      return;
    }

    setClaim('sending');
    try {
      // The server re-checks the balance, holds the Rupees with a ledger entry and queues
      // the payout. Neither the amount nor the balance in this request may be trusted.
      // The confirmation below follows only from a 2xx: nothing here may tell a player a
      // request exists that the server has not recorded.
      const raised = await api<{ etaMinHours?: number; etaMaxHours?: number }>('/withdrawals', {
        method: 'POST',
        body: JSON.stringify({ amount: value, upiId: upiId.trim() }),
      });
      setOutcome({
        kind: 'raised',
        etaMinHours: raised?.etaMinHours ?? settings?.etaMinHours ?? 0,
        etaMaxHours: raised?.etaMaxHours ?? settings?.etaMaxHours ?? 0,
      });
      setAmount('');
      await reloadBalance();
    } catch (error) {
      // A reason the server gave belongs to the player. Only an unexplained failure —
      // offline, a 5xx, a route that is not there — becomes the generic message.
      const explained =
        error instanceof ApiError &&
        error.status >= 400 &&
        error.status < 500 &&
        error.status !== 404
          ? error.message
          : undefined;
      setOutcome({ kind: 'failed', reason: explained });
    } finally {
      setClaim('idle');
    }
  }

  return (
    // `bare`: no tab bar on this screen, so no room is kept for one.
    <div className="bare min-h-dvh">
      <GradientHeader
        title="Withdraw"
        // Whoever linked here says where back goes; the wallet is the default.
        onBack={() => router.push(back)}
        action={
          <Link
            href="/wallet#history"
            className="whitespace-nowrap text-sm font-semibold text-white/90"
          >
            History
          </Link>
        }
      />

      <div className="space-y-5 px-4 pb-6 pt-5">
        {/* What there is to withdraw. Rupees — the account holds nothing else. */}
        <section
          className="relative overflow-hidden rounded-2xl px-5 py-5 text-white"
          style={{
            backgroundImage: 'linear-gradient(118deg, #9333ea 0%, #7e22ce 52%, #581c87 100%)',
          }}
        >
          <Glints />
          <div className="relative flex items-center gap-2">
            <Wallet className="h-[18px] w-[18px] text-[#f5c451]" />
            <span className="text-[15px] font-semibold text-white/90">Available balance</span>
          </div>
          <div className="relative mt-2 flex items-center gap-3">
            <CoinIcon className="h-8 w-8 shrink-0 text-[#f5c451]" />
            <span className="text-4xl font-extrabold tabular">
              {player ? formatRupees(player.balance) : '—'}
            </span>
            <button
              type="button"
              onClick={() => void reloadBalance()}
              aria-label="Reload balance"
              className="grid h-9 w-9 place-items-center rounded-full bg-white/15"
            >
              <RefreshCw className={`h-5 w-5 ${refreshing ? 'animate-spin' : ''}`} />
            </button>
          </div>
          <p className="relative mt-1 text-[13px] text-white/75">Rupees, not money</p>
        </section>

        {/* Destination. One channel, so it is shown as the chosen one, not as a choice. */}
        <section>
          <Label>Withdraw to</Label>
          <div className="rounded-2xl border-2 border-brand bg-brand-soft p-4">
            <div className="flex items-center gap-4">
              <UpiMark className="h-12 w-12 shrink-0" />
              <span className="min-w-0 flex-1">
                <span className="block text-[17px] font-bold text-ink">UPI</span>
                <span className="block text-sm text-ink-muted">GPay, PhonePe, Paytm, BHIM</span>
              </span>
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full border-2 border-brand">
                <span className="h-3 w-3 rounded-full bg-brand" />
              </span>
            </div>

            <label htmlFor="upi-id" className="mt-4 block text-[13px] font-bold text-ink">
              Your UPI ID
            </label>
            <div className="relative mt-1.5">
              <input
                id="upi-id"
                inputMode="email"
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                value={upiId}
                onChange={(event) => {
                  setUpiId(event.target.value.replace(/\s/g, ''));
                }}
                placeholder="yourname@bank"
                aria-describedby="upi-id-hint"
                className={`w-full rounded-xl border-2 bg-surface-raised py-3 pl-3.5 pr-10 text-[16px] font-bold text-ink outline-none transition-colors placeholder:font-normal placeholder:text-ink-muted ${
                  idValid ? 'border-brand' : 'border-line focus:border-brand'
                }`}
              />
              {idValid ? (
                <Check
                  aria-hidden
                  className="pointer-events-none absolute right-3 top-1/2 h-5 w-5 -translate-y-1/2 text-brand"
                />
              ) : null}
            </div>
            {/* A tick appears once the address is well formed; until then say what is
                missing. Somebody halfway through typing has not made a mistake, so the
                warning waits for the @ they are clearly heading towards. */}
            {upiId.length > 0 && !idValid ? (
              <p className="mt-1.5 text-[13px] font-semibold text-game-red">
                {upiId.includes('@')
                  ? 'That does not look like a UPI ID. It should read like yourname@bank.'
                  : 'A UPI ID has an @ in it, like yourname@bank.'}
              </p>
            ) : null}
            <p id="upi-id-hint" className="mt-1.5 text-[12px] leading-relaxed text-ink-muted">
              The Rupees are paid to this address. Check it character by character — a transfer to
              the wrong ID cannot be reversed.
            </p>
          </div>
        </section>

        {/* Amount. Never more than the account holds. */}
        <section className="rounded-2xl bg-surface-raised p-4 shadow-[0_1px_0_rgb(var(--line))]">
          <div className="mb-3 flex items-center gap-2">
            <Wallet className="h-6 w-6 text-gold" />
            <h2 className="text-[19px] font-extrabold">Amount</h2>
          </div>

          {/* The figures most people pick, so the common case is one tap rather than a
                number typed on a phone keyboard. A chip over the balance stays tappable:
                it is refused when Withdraw is pressed, with the reason said out loud. */}
          <div className="mb-4 grid grid-cols-3 gap-3">
            {PRESETS.map((preset) => {
              const active = value === preset;
              return (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setAmount(String(preset))}
                  className={`flex items-center justify-center gap-1.5 rounded-xl border-2 py-3 text-lg font-bold tabular transition-colors ${
                    active
                      ? 'border-brand bg-brand text-white'
                      : 'border-line bg-surface-raised text-brand'
                  }`}
                >
                  <span className={active ? 'text-white/80' : 'text-ink-muted'}>₹</span>
                  {short(preset)}
                </button>
              );
            })}
          </div>

          <div
            className={`flex items-center gap-3 rounded-2xl border-2 px-4 py-3.5 ${
              tooLow || tooHigh ? 'border-red-500' : 'border-line'
            }`}
          >
            <CoinIcon className="h-6 w-6 shrink-0 text-gold" />
            <span className="h-6 w-px bg-line" aria-hidden />
            <input
              inputMode="numeric"
              value={value ? value.toLocaleString('en-IN') : ''}
              onChange={(event) => {
                setAmount(event.target.value);
              }}
              placeholder="0"
              aria-label="Amount in Rupees"
              className="w-full min-w-0 bg-transparent text-xl font-bold tabular text-brand outline-none placeholder:text-ink-muted"
            />
            {value ? (
              <button
                type="button"
                onClick={() => setAmount('')}
                aria-label="Clear amount"
                className="grid h-7 w-7 shrink-0 place-items-center rounded-full border border-line text-ink-muted"
              >
                <X className="h-4 w-4" />
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => setAmount(String(available))}
              className="shrink-0 rounded-lg border border-brand px-3 py-1.5 text-[13px] font-bold text-brand"
            >
              All
            </button>
          </div>

          <div className="mt-2.5 flex items-baseline justify-between gap-3 text-[13px]">
            <span className="text-ink-muted">Withdrawable balance</span>
            <span className="font-bold tabular text-ink">{formatRupees(String(available))}</span>
          </div>
          <p
            className={`mt-1 text-[12px] ${tooLow || tooHigh ? 'text-red-500' : 'text-ink-muted'}`}
          >
            {tooHigh
              ? 'More than you hold — withdraw your balance or less.'
              : `Minimum ${formatRupees(String(MIN_WITHDRAW))}.`}
          </p>
        </section>

        {/* What a player should know before sending the request. */}
        <section className="rounded-2xl bg-surface-raised p-5 shadow-[0_1px_0_rgb(var(--line))]">
          <p className="mb-3 text-[13px] font-bold uppercase tracking-[0.14em] text-ink-muted">
            Before you withdraw
          </p>
          <ul className="space-y-2.5">
            {[
              'The amount is capped at the Rupees in your wallet.',
              `The smallest withdrawal is ${formatRupees(String(MIN_WITHDRAW))}.`,
              'A wrong UPI ID cannot be undone. Check it before you send the request.',
              'Requests are reviewed before the payout is made.',
            ].map((line) => (
              <li key={line} className="flex gap-2.5 text-[14px] leading-relaxed text-ink-muted">
                <span aria-hidden className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-gold" />
                <span>{line}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      {/* The action bar, pinned to the bottom of the screen. Always pressable: pressing
          it is how a player is told what is standing in the way. */}
      <section className="fixed inset-x-0 bottom-0 z-30">
        <div className="mx-auto max-w-screen-sm bg-surface-raised shadow-[0_-8px_24px_rgba(16,24,40,0.12)]">
          <span
            aria-hidden
            className="block h-[3px] w-full"
            style={{
              backgroundImage:
                'linear-gradient(90deg, #9333ea 0%, #e6aa28 48%, #e6aa28 52%, #9333ea 100%)',
            }}
          />
          <div className="safe-bottom px-4 pb-3 pt-3">
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-[13px] text-ink-muted">Withdrawing</span>
              <span className="text-[15px] font-bold tabular text-brand">
                {formatRupees(String(value))}
              </span>
            </div>
            <button
              type="button"
              disabled={claim === 'sending'}
              onClick={() => void submit()}
              className="btn-primary mt-2 flex w-full items-center justify-center gap-2 py-3.5 text-[16px]"
            >
              {claim === 'sending' ? <Loader2 className="h-5 w-5 animate-spin" /> : null}
              Withdraw
            </button>
            <p className="mt-1.5 flex items-center gap-1.5 text-[12px] text-ink-muted">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
              {settings && !settings.open
                ? 'Withdrawals are paused right now.'
                : 'Paid to your UPI ID after review.'}
            </p>
          </div>
        </div>
      </section>

      {outcome ? <OutcomeDialog outcome={outcome} onClose={() => setOutcome(null)} /> : null}
    </div>
  );
}

/**
 * What came of pressing Withdraw. One dialog, three messages, each tied to the thing
 * that actually happened — see the Outcome type.
 */
function OutcomeDialog({ outcome, onClose }: { outcome: Outcome; onClose: () => void }) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose();
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  const raised = outcome.kind === 'raised';
  const window_ =
    raised && outcome.etaMinHours && outcome.etaMaxHours
      ? `${outcome.etaMinHours}–${outcome.etaMaxHours} hours`
      : null;

  const title = raised
    ? 'Request raised'
    : outcome.kind === 'closed'
      ? 'Withdrawals are paused'
      : 'Something went wrong';

  const body = raised
    ? window_
      ? `Your withdrawal request has been raised. You will receive it in ${window_}.`
      : 'Your withdrawal request has been raised.'
    : outcome.kind === 'closed'
      ? 'Withdrawals are not being accepted at the moment. Please try again later — your balance is untouched.'
      : (outcome.reason ?? 'Please try again in a little while. Nothing has been deducted.');

  return (
    <div
      // !mt-0: among the page's spaced children, whose margin would move a fixed box too.
      className="fixed inset-0 z-50 !mt-0 grid place-items-center px-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="outcome-title"
    >
      <button
        type="button"
        aria-label="Close"
        onClick={onClose}
        className="absolute inset-0 bg-black/55 backdrop-blur-[2px]"
      />

      <div className="relative w-full max-w-sm rounded-3xl bg-surface-raised p-6 text-center shadow-2xl">
        <span
          className={`mx-auto grid h-14 w-14 place-items-center rounded-full ${
            raised ? 'bg-brand text-white' : 'bg-brand-soft text-brand'
          }`}
        >
          {raised ? (
            <Check className="h-7 w-7" />
          ) : outcome.kind === 'closed' ? (
            <Clock className="h-7 w-7" />
          ) : (
            <CircleAlert className="h-7 w-7" />
          )}
        </span>
        <p id="outcome-title" className="mt-4 text-[19px] font-extrabold text-ink">
          {title}
        </p>
        <p className="mt-1.5 text-[14px] leading-relaxed text-ink-muted">{body}</p>

        <button
          type="button"
          onClick={onClose}
          className="btn-primary mt-5 w-full py-3.5 text-[16px]"
        >
          {raised ? 'Done' : 'OK'}
        </button>
      </div>
    </div>
  );
}

function Label({ children }: { children: React.ReactNode }) {
  return (
    <p className="mb-3 text-[13px] font-bold uppercase tracking-[0.14em] text-ink-muted">
      {children}
    </p>
  );
}

/** The faint arcs across the balance card, as on the deposit screens. */
function Glints() {
  return (
    <span aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      <span className="absolute -right-16 -top-20 h-56 w-56 rounded-full bg-white/[0.07]" />
      <span className="absolute -bottom-24 -right-4 h-48 w-48 rounded-full bg-white/[0.05]" />
      <span className="absolute bottom-4 right-5 text-[15px] tracking-[0.35em] text-white/45">
        **** ****
      </span>
    </span>
  );
}

/** The payout channel's mark: Rupees leaving a wallet, in the brand's two colours. */
function UpiMark({ className = 'h-12 w-12' }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" aria-hidden className={className}>
      <rect x="0" y="0" width="48" height="48" rx="12" fill="#9333ea" />
      <path
        d="M14 30V18.5A2.5 2.5 0 0 1 16.5 16H30"
        fill="none"
        stroke="#ffffff"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <path
        d="M14 29.5A2.5 2.5 0 0 0 16.5 32H32a2 2 0 0 0 2-2v-8a2 2 0 0 0-2-2H16.5"
        fill="none"
        stroke="#e6aa28"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <circle cx="29" cy="26" r="2" fill="#e6aa28" />
    </svg>
  );
}

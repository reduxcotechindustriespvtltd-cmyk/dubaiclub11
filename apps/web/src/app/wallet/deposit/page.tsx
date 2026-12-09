'use client';

// app/wallet/deposit/page.tsx
// UPI-QR deposit: tapping Deposit opens a sheet with a UPI QR for the selected amount.
// Needs:  npm i qrcode.react
// Env:    NEXT_PUBLIC_UPI_ID=yourid@bank   NEXT_PUBLIC_UPI_NAME="Name on that bank account"

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { QRCodeSVG } from 'qrcode.react';
import {
  Check,
  Clock,
  Copy,
  Gift,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Wallet,
  X,
} from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { useAuthSheet } from '@/components/auth-sheet';
import { GradientHeader } from '@/components/gradient-header';
import { CoinIcon } from '@/components/icons';
import { formatRupees } from '@/lib/format';
import { useBackTarget, useNumberParam } from '@/lib/use-back-target';
import {
  CASHBACK_TIERS,
  MAX_CASHBACK_PERCENT,
  MAX_DEPOSIT,
  MIN_DEPOSIT,
  QR_TTL_SECONDS,
  UPI_ID,
  UPI_NAME,
  UPI_PER_PAYMENT_CAP,
  depositCashback,
  depositCashbackPercent,
  nextCashbackTier,
  inrExact,
} from '@/lib/upi';

/** The figures the reference sheet offers, in the order it offers them. Each clears the minimum. */
const PRESETS = [250, 500, 1000, 2000, 5000, 10000];

/** 1000 -> "1K", so the larger chips stay one short word wide. */
const short = (value: number) => (value >= 1000 ? `${value / 1000}K` : String(value));

/** Short unique reference that goes into the UPI note (tn). */
function newOrderId() {
  const time = Date.now().toString(36).toUpperCase();
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `DEP${time}${rand}`;
}

/** Built by hand: some UPI apps reject "%40" in pa and "+" for spaces. */
function upiLink(amount: number, orderId: string) {
  return (
    `upi://pay?pa=${UPI_ID}` +
    `&pn=${encodeURIComponent(UPI_NAME)}` +
    `&am=${amount.toFixed(2)}` +
    `&cu=INR` +
    `&tn=${orderId}`
  );
}

type Checkout = { amount: number; orderId: string; expiresAt: number };

export default function DepositPage() {
  const { player, loading, refreshPlayer } = useAuth();
  const { openLogin } = useAuthSheet();
  const router = useRouter();
  const [amount, setAmount] = useState(String(MIN_DEPOSIT));
  const [refreshing, setRefreshing] = useState(false);
  const [checkout, setCheckout] = useState<Checkout | null>(null);
  const back = useBackTarget('/wallet');

  // A row on the bonus chart opens this screen with its own figure already chosen.
  // Applied once, and never over something the player has since typed themselves.
  const preset = useNumberParam('amount');
  const applied = useRef(false);
  useEffect(() => {
    if (preset === null || applied.current) return;
    applied.current = true;
    setAmount(String(preset));
  }, [preset]);

  useEffect(() => {
    if (!loading && !player) openLogin('/wallet/deposit', 'adding money', 'area');
  }, [loading, player, openLogin]);

  const value = Number(amount.replace(/[^\d]/g, '')) || 0;
  const tooLow = value > 0 && value < MIN_DEPOSIT;
  const tooHigh = value > MAX_DEPOSIT;
  // Allowed here, but the payer's own UPI app will very likely refuse it, so it is
  // called out before they reach the QR rather than after the payment fails.
  const overUpiCap = !tooHigh && value > UPI_PER_PAYMENT_CAP;
  const canDeposit = Boolean(player) && Boolean(UPI_ID) && value >= MIN_DEPOSIT && !tooHigh;
  const cashback = depositCashback(value);
  const rate = depositCashbackPercent(value);
  // What a slightly larger deposit would be worth, so a player a little short of the
  // next band is told so rather than left to work it out from the table.
  const better = nextCashbackTier(value);

  async function reloadBalance() {
    setRefreshing(true);
    try {
      await refreshPlayer();
    } catch {
      // The chip simply keeps the figure it had; a failed reload is not worth a dialog.
    } finally {
      setRefreshing(false);
    }
  }

  const startCheckout = useCallback(
    (forAmount: number) =>
      setCheckout({
        amount: forAmount,
        orderId: newOrderId(),
        expiresAt: Date.now() + QR_TTL_SECONDS * 1000,
      }),
    [],
  );

  return (
    // `bare`: no tab bar on this screen, so no room is kept for one.
    <div className="bare min-h-dvh">
      <GradientHeader
        title="Deposit"
        // Never router.back(): this screen is reached from the UPI step as well, and
        // backing into a payment that was just left is nonsense. Whoever linked here
        // says where back goes; the wallet is the default.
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
        {/* Balance */}
        <section
          className="relative overflow-hidden rounded-2xl px-5 py-5 text-white"
          style={{
            backgroundImage: 'linear-gradient(118deg, #9333ea 0%, #7e22ce 52%, #581c87 100%)',
          }}
        >
          <Glints />
          <div className="relative flex items-center gap-2">
            <Wallet className="h-[18px] w-[18px] text-[#f5c451]" />
            <span className="text-[15px] font-semibold text-white/90">Balance</span>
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

        {/* Method */}
        <section>
          <Label>Deposit method</Label>
          <div className="flex items-center gap-3 rounded-2xl border-2 border-brand bg-brand-soft p-4">
            {/* The network's mark and the apps that pay it, on white: printed logos,
                and the card's tint behind them would read as part of the artwork. The
                mark names the three apps already, so the line under the title says the
                thing it does not — short enough to stay one line down to 320px. */}
            <span className="grid h-14 w-[4.5rem] shrink-0 place-items-center rounded-xl bg-white p-1">
              <img src="/art/upi-apps.webp" alt="" className="h-full w-full object-contain" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[17px] font-bold text-ink">UPI-QR</span>
              <span className="block text-[13px] text-ink-muted">Any UPI app</span>
            </span>
            <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full border-2 border-brand">
              <span className="h-3 w-3 rounded-full bg-brand" />
            </span>
          </div>
        </section>

        {/* The standing cashback offer. Stated as a bonus on top of the deposit, which
            is what it is — it does not reduce what the payer transfers. */}
        <section
          className="relative overflow-hidden rounded-2xl px-5 py-4 text-white"
          style={{
            backgroundImage: 'linear-gradient(104deg, #b8860f 0%, #e0a92e 55%, #f5c451 100%)',
          }}
        >
          <Gift aria-hidden className="absolute -right-3 -top-3 h-24 w-24 text-white/20" />
          <p className="relative text-[11px] font-bold uppercase tracking-[0.18em] text-white/85">
            Deposit offer
          </p>
          <p className="relative mt-1 text-[22px] font-extrabold leading-tight">
            Up to {MAX_CASHBACK_PERCENT}% cashback
          </p>
          <p className="relative mt-1 text-[13px] text-white/90">
            The more you deposit, the more comes back. Credited as bonus Rupees once your payment is
            verified.
          </p>

          {/* The bands, smallest first, so the ladder reads the way a deposit grows.
              Each rate is quoted against the whole deposit, not the part above its
              threshold, which is what the table below actually pays. */}
          <div className="relative mt-3 grid grid-cols-4 gap-2">
            {[...CASHBACK_TIERS].reverse().map((tier) => {
              const reached = value >= tier.from;
              return (
                <button
                  key={tier.from}
                  type="button"
                  onClick={() => setAmount(String(tier.from))}
                  className={`rounded-lg px-1 py-2 text-center transition-colors ${
                    reached ? 'bg-white/30' : 'bg-black/15'
                  }`}
                >
                  <span className="block text-[15px] font-extrabold leading-none">
                    {tier.percent}%
                  </span>
                  <span className="mt-1 block text-[10px] font-semibold leading-none text-white/85">
                    ₹{tier.from.toLocaleString('en-IN')}+
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Amount */}
        <section className="rounded-2xl bg-surface-raised p-4 shadow-[0_1px_0_rgb(var(--line))]">
          <div className="mb-4 flex items-center gap-2">
            <Wallet className="h-6 w-6 text-gold" />
            <h2 className="text-[19px] font-extrabold">Deposit amount</h2>
          </div>

          <div className="grid grid-cols-3 gap-3">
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
            className={`mt-4 flex items-center gap-3 rounded-2xl border-2 px-4 py-3.5 ${
              tooLow || tooHigh ? 'border-red-500' : 'border-line'
            }`}
          >
            <span className="text-xl font-bold text-gold-ink">₹</span>
            <span className="h-6 w-px bg-line" aria-hidden />
            <input
              inputMode="numeric"
              value={value ? value.toLocaleString('en-IN') : ''}
              onChange={(event) => setAmount(event.target.value)}
              placeholder="0"
              aria-label="Amount in rupees"
              className="w-full bg-transparent text-xl font-bold tabular text-brand outline-none placeholder:text-ink-muted"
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
          </div>
          <p
            role={tooLow || tooHigh ? 'alert' : undefined}
            className={`mt-2 px-1 text-[13px] ${
              tooLow || tooHigh ? 'font-semibold text-game-red' : 'text-ink-muted'
            }`}
          >
            {/* When something is wrong, name the thing that is wrong. Turning the
                standing hint red tells somebody a rule has been broken but leaves
                them to work out which half of it. */}
            {tooHigh
              ? `That is more than ${inrExact(MAX_DEPOSIT)}, the most you can send in one go.`
              : tooLow
                ? `The smallest deposit is ${inrExact(MIN_DEPOSIT)}.`
                : `Minimum ${inrExact(MIN_DEPOSIT)} · maximum ${inrExact(MAX_DEPOSIT)}`}
          </p>
          {overUpiCap ? (
            <p className="mt-1 px-1 text-[13px] text-amber-600">
              Most UPI apps refuse a single payment over {inrExact(UPI_PER_PAYMENT_CAP)}. Split a
              larger deposit across several payments.
            </p>
          ) : null}

          {cashback > 0 && !tooLow && !tooHigh ? (
            <div className="mt-3 rounded-xl bg-brand-soft px-3.5 py-3">
              <div className="flex items-center gap-2.5">
                <Gift className="h-5 w-5 shrink-0 text-brand" />
                <p className="text-[13px] text-ink">
                  {rate}% back — <b className="text-brand">{inrExact(cashback)}</b> on this deposit,{' '}
                  {formatRupees(String(value + cashback))} in total.
                </p>
              </div>
              {better ? (
                <button
                  type="button"
                  onClick={() => setAmount(String(better.from))}
                  className="mt-2 w-full rounded-lg border border-brand/40 px-3 py-2 text-left text-[12px] font-semibold text-brand"
                >
                  Add {inrExact(better.toGo)} more for {better.percent}% back —{' '}
                  {inrExact(Math.floor((better.from * better.percent) / 100))} on{' '}
                  {inrExact(better.from)}
                </button>
              ) : null}
            </div>
          ) : null}
        </section>

        <p className="px-1 text-[13px] leading-relaxed text-ink-muted">
          Rupees are credited only after your payment is verified. The cashback is credited with
          them.
        </p>
      </div>

      {/* Pay bar */}
      <div className="fixed inset-x-0 bottom-0 z-30">
        <div className="safe-bottom mx-auto flex max-w-screen-sm items-center gap-3 border-t border-line bg-surface-raised px-4 py-3 shadow-[0_-8px_24px_rgba(16,24,40,0.12)]">
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] text-ink-muted">Recharge method</p>
            <p className="truncate text-[15px] font-bold text-brand">UPI-QR</p>
          </div>
          {/* The UPI screen carries the flow from here; the amount rides along in the
              URL so it does not have to be picked twice. */}
          <Link
            href={value ? `/wallet/upi?amount=${value}` : '/wallet/upi'}
            className="btn-primary shrink-0 px-6 py-3.5 text-[17px]"
          >
            Deposit {inrExact(value)}
          </Link>
        </div>
      </div>

      {checkout ? (
        <CheckoutSheet
          key={checkout.orderId}
          checkout={checkout}
          onClose={() => setCheckout(null)}
          onRenew={() => startCheckout(checkout.amount)}
        />
      ) : null}
    </div>
  );
}

/* ---------------- Checkout sheet ---------------- */

type ClaimState = 'idle' | 'sending' | 'sent' | 'error';

function CheckoutSheet({
  checkout,
  onClose,
  onRenew,
}: {
  checkout: Checkout;
  onClose: () => void;
  onRenew: () => void;
}) {
  const { amount, orderId, expiresAt } = checkout;
  const link = upiLink(amount, orderId);
  const remaining = useCountdown(expiresAt);
  const expired = remaining <= 0;

  const router = useRouter();
  const [utr, setUtr] = useState('');
  const [claim, setClaim] = useState<ClaimState>('idle');
  const utrValid = /^\d{12}$/.test(utr);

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

  async function submitUtr() {
    if (!utrValid) return;
    setClaim('sending');
    try {
      // Server stores the claim and credits Rupees only after matching it with the bank alert.
      // The real endpoint. It records the claim and credits nothing: an operator who
      // can see the bank account approves it, and only then do the Rupees move.
      await api('/deposits', {
        method: 'POST',
        body: JSON.stringify({ orderId, amount, utr }),
      });
      setClaim('sent');
      // Off the payment screen and onto the wallet, which is where somebody who has
      // just paid is heading anyway. The reference travels in the URL so the wallet
      // can say what happened without any shared state between the two pages, and so
      // the message survives a refresh.
      router.push(`/wallet?deposited=${encodeURIComponent(utr)}`);
    } catch {
      setClaim('error');
    }
  }

  const mm = String(Math.floor(remaining / 60)).padStart(2, '0');
  const ss = String(remaining % 60).padStart(2, '0');

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-label="Scan to pay"
    >
      <button
        type="button"
        aria-label="Close"
        onClick={onClose}
        className="absolute inset-0 bg-black/55 backdrop-blur-[2px]"
      />

      <div className="safe-bottom relative max-h-[92dvh] w-full max-w-screen-sm overflow-y-auto rounded-t-3xl bg-surface-raised px-5 pb-6 pt-3 shadow-2xl sm:max-w-md sm:rounded-3xl">
        <span
          className="mx-auto mb-3 block h-1.5 w-10 rounded-full bg-line sm:hidden"
          aria-hidden
        />

        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[13px] font-bold uppercase tracking-[0.14em] text-ink-muted">
              Scan to pay
            </p>
            <p className="mt-1 text-3xl font-extrabold tabular text-brand">{inrExact(amount)}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-line text-ink-muted"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div
          className={`mt-3 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[13px] font-semibold tabular ${
            expired
              ? 'bg-red-500/10 text-red-500'
              : remaining < 60
                ? 'bg-amber-500/15 text-amber-600'
                : 'bg-brand-soft text-brand'
          }`}
        >
          <Clock className="h-3.5 w-3.5" />
          {expired ? 'QR expired' : `Valid for ${mm}:${ss}`}
        </div>

        <div className="relative mx-auto mt-4 w-fit rounded-2xl border-2 border-brand/30 bg-white p-3">
          <QRCodeSVG
            value={link}
            size={232}
            level="M"
            marginSize={1}
            bgColor="#ffffff"
            fgColor="#1a1027"
            className={expired ? 'opacity-15 blur-[2px]' : ''}
          />
          {expired ? (
            <div className="absolute inset-0 grid place-items-center">
              <button
                type="button"
                onClick={onRenew}
                className="btn-primary inline-flex items-center gap-2 px-5 py-3 text-[15px]"
              >
                <RefreshCw className="h-4 w-4" />
                New QR
              </button>
            </div>
          ) : null}
        </div>
        <p className="mt-2 text-center text-[13px] text-ink-muted">
          GPay · PhonePe · Paytm · any UPI app
        </p>

        {!expired ? (
          <a
            href={link}
            className="mt-4 flex items-center justify-center gap-2 rounded-2xl border-2 border-brand py-3 text-[15px] font-bold text-brand sm:hidden"
          >
            <Smartphone className="h-5 w-5" />
            Pay with UPI app
          </a>
        ) : null}

        <div className="mt-4 divide-y divide-line rounded-2xl border border-line">
          <CopyRow label="UPI ID" value={UPI_ID} />
          <CopyRow label="Order ID" value={orderId} />
        </div>

        <ul className="mt-4 space-y-1.5 px-1 text-[13px] leading-relaxed text-ink-muted">
          <li>
            • Pay exactly <b className="text-ink">{inrExact(amount)}</b>. Don&apos;t edit the amount
            or the note.
          </li>
          <li>• One QR, one payment. Generate a new QR for every deposit.</li>
        </ul>

        <div className="mt-5 rounded-2xl bg-brand-soft p-4">
          {claim === 'sent' ? (
            <div className="flex items-start gap-3">
              <ShieldCheck className="mt-0.5 h-6 w-6 shrink-0 text-brand" />
              <div>
                <p className="font-bold text-ink">Transaction successful</p>
                <p className="mt-0.5 text-[13px] text-ink-muted">
                  Your wallet will be credited within 30 minutes, once UTR {utr} is checked against
                  the bank.
                </p>
                <button
                  type="button"
                  onClick={onClose}
                  className="btn-primary mt-3 px-5 py-2.5 text-[15px]"
                >
                  Done
                </button>
              </div>
            </div>
          ) : (
            <>
              <label htmlFor="utr" className="block text-[15px] font-bold text-ink">
                Paid? Enter the 12-digit UTR
              </label>
              <p className="mt-0.5 text-[12px] text-ink-muted">
                Find it in your UPI app under the payment, as &quot;UPI Ref No&quot; or
                &quot;UTR&quot;.
              </p>
              <div className="mt-3 flex gap-2">
                <input
                  id="utr"
                  inputMode="numeric"
                  autoComplete="off"
                  maxLength={12}
                  value={utr}
                  onChange={(event) => {
                    setUtr(event.target.value.replace(/\D/g, '').slice(0, 12));
                    if (claim === 'error') setClaim('idle');
                  }}
                  placeholder="123456789012"
                  className="min-w-0 flex-1 rounded-xl border-2 border-line bg-surface-raised px-3 py-2.5 text-[16px] font-bold tracking-wider tabular text-ink outline-none placeholder:font-normal placeholder:text-ink-muted focus:border-brand"
                />
                <button
                  type="button"
                  disabled={!utrValid || claim === 'sending'}
                  onClick={() => void submitUtr()}
                  className="btn-primary inline-flex shrink-0 items-center gap-2 px-4 py-2.5 text-[15px]"
                >
                  {claim === 'sending' ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  Submit
                </button>
              </div>
              {/* A greyed-out button is not an explanation. Somebody who has typed
                  nine digits and cannot press Submit deserves to be told it wants
                  twelve, and how many are still missing, rather than having to count
                  them. Silent until they start typing. */}
              {claim === 'error' ? (
                <p role="alert" className="mt-2 text-[13px] font-semibold text-game-red">
                  Couldn&apos;t submit. Check your connection and try again.
                </p>
              ) : utr.length > 0 && !utrValid ? (
                <p className="mt-2 text-[13px] font-semibold text-game-red">
                  A UTR is 12 digits — {12 - utr.length} to go.
                </p>
              ) : (
                <p className="mt-2 text-[12px] text-ink-muted">Numbers only, exactly 12 of them.</p>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function CopyRow({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard can be blocked; the value is still visible.
    }
  }

  return (
    <div className="flex items-center gap-3 px-4 py-3">
      <span className="w-20 shrink-0 text-[13px] text-ink-muted">{label}</span>
      <span className="min-w-0 flex-1 truncate text-[15px] font-semibold tabular text-ink">
        {value}
      </span>
      <button
        type="button"
        onClick={() => void copy()}
        aria-label={`Copy ${label}`}
        className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-line text-ink-muted"
      >
        {copied ? <Check className="h-4 w-4 text-brand" /> : <Copy className="h-4 w-4" />}
      </button>
    </div>
  );
}

/** Seconds left until `deadline`, ticking once a second. */
function useCountdown(deadline: number) {
  const calc = () => Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
  const [left, setLeft] = useState(calc);

  useEffect(() => {
    setLeft(calc());
    const id = setInterval(() => setLeft(calc()), 1000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deadline]);

  return left;
}

/* ---------------- Small pieces ---------------- */

function Label({ children }: { children: React.ReactNode }) {
  return (
    <p className="mb-3 text-[13px] font-bold uppercase tracking-[0.14em] text-ink-muted">
      {children}
    </p>
  );
}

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

'use client';

// app/wallet/upi/page.tsx
// /wallet/upi?amount=100 — the UPI QR for that amount, with a timer, a "pay with app"
// button for phones, and a box for the UTR once the player has paid.
// Needs:  npm i qrcode.react

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { QRCodeSVG } from 'qrcode.react';
import {
  ArrowLeft,
  Check,
  CircleAlert,
  Clock,
  Copy,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { useAuthSheet } from '@/components/auth-sheet';
import { GradientHeader } from '@/components/gradient-header';
import {
  MAX_DEPOSIT,
  MIN_DEPOSIT,
  UPI_ID,
  depositCashback,
  depositCashbackPercent,
  type UpiOrder,
  inrExact,
  isValidAmount,
  makeOrder,
  parseAmount,
  upiLink,
} from '@/lib/upi';

/** sessionStorage key: a refresh keeps the same order instead of minting a new one. */
const STORE_KEY = 'upi-order';

export default function UpiPage() {
  // useSearchParams needs a Suspense boundary in the App Router.
  return (
    <Suspense
      fallback={
        <PageShell>
          <Spinner />
        </PageShell>
      }
    >
      <UpiPayment />
    </Suspense>
  );
}

function UpiPayment() {
  const params = useSearchParams();
  const amount = parseAmount(params.get('amount'));
  const valid = isValidAmount(amount);

  const { player, loading } = useAuth();
  const { openLogin } = useAuthSheet();
  const router = useRouter();
  const [order, setOrder] = useState<UpiOrder | null>(null);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    if (!loading && !player) openLogin(`/wallet/upi?amount=${amount}`, 'adding money', 'area');
  }, [loading, player, openLogin, amount]);

  // Made in the browser, never during server render, so the two can't disagree. Reuses a
  // still-valid order for the same amount, so refreshing doesn't create a second one.
  useEffect(() => {
    if (!valid) {
      setOrder(null);
      return;
    }
    setOrder(loadOrder(amount) ?? saveOrder(makeOrder(amount)));
  }, [amount, valid]);

  if (!UPI_ID) {
    return (
      <PageShell>
        <Notice
          title="Payments aren't set up"
          body="NEXT_PUBLIC_UPI_ID is missing from the environment."
        />
      </PageShell>
    );
  }

  if (!valid) {
    return (
      <PageShell>
        <Notice
          title="Invalid amount"
          body={`Choose an amount between ${inrExact(MIN_DEPOSIT)} and ${inrExact(MAX_DEPOSIT)}.`}
        />
      </PageShell>
    );
  }

  return (
    // Leaving mid-payment is the one move that can cost a player money they have already
    // sent, so the back arrow asks first. Only while a live QR is on screen; with nothing
    // to lose the arrow just goes back.
    <PageShell onBack={order ? () => setLeaving(true) : undefined}>
      {order ? (
        <QrCard
          key={order.orderId}
          order={order}
          onRenew={() => setOrder(saveOrder(makeOrder(amount)))}
        />
      ) : (
        <Spinner />
      )}
      {leaving && order ? (
        <LeaveDialog
          amount={order.amount}
          onStay={() => setLeaving(false)}
          onChangeAmount={() => {
            // The order is left in sessionStorage on purpose: coming back to the same
            // amount within the ten minutes shows the same QR and the same reference,
            // which matters if the payment has in fact already gone through.
            setLeaving(false);
            router.push('/wallet/deposit');
          }}
        />
      ) : null}
    </PageShell>
  );
}

/** Asked before the back arrow is allowed to take a player off a live QR. */
function LeaveDialog({
  amount,
  onStay,
  onChangeAmount,
}: {
  amount: number;
  onStay: () => void;
  onChangeAmount: () => void;
}) {
  // Escape backs out of the dialog, not off the screen, and the page behind holds still.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onStay();
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener('keydown', onKey);
    };
  }, [onStay]);

  return (
    <div
      // !mt-0: this sits among the shell's space-y-5 children, which would otherwise put
      // a 20px top margin on it — and a margin moves a fixed box too, leaving a strip of
      // the header uncovered at the top of the screen.
      className="fixed inset-0 z-50 !mt-0 grid place-items-center px-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="leave-title"
    >
      <button
        type="button"
        aria-label="Close"
        onClick={onStay}
        className="absolute inset-0 bg-black/55 backdrop-blur-[2px]"
      />

      <div className="relative w-full max-w-sm rounded-3xl bg-surface-raised p-6 text-center shadow-2xl">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-brand-soft">
          <CircleAlert className="h-7 w-7 text-brand" />
        </span>
        <p id="leave-title" className="mt-4 text-[19px] font-extrabold text-ink">
          Leave this payment?
        </p>
        <p className="mt-1.5 text-[14px] leading-relaxed text-ink-muted">
          The QR for <b className="text-ink">{inrExact(amount)}</b> is still open. If you have
          already paid, stay here and submit the UTR — that is what gets your Rupees credited.
        </p>

        <button
          type="button"
          onClick={onStay}
          className="btn-primary mt-5 w-full py-3.5 text-[16px]"
        >
          Stay and finish paying
        </button>
        <button
          type="button"
          onClick={onChangeAmount}
          className="btn-secondary mt-3 w-full py-3.5 text-[16px]"
        >
          Change amount
        </button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------------------------ */

type ClaimState = 'idle' | 'sending' | 'sent' | 'error';

function QrCard({ order, onRenew }: { order: UpiOrder; onRenew: () => void }) {
  const router = useRouter();
  const { amount, orderId, expiresAt } = order;
  const link = upiLink(amount, orderId);
  const remaining = useCountdown(expiresAt);
  const expired = remaining <= 0;

  const [utr, setUtr] = useState('');
  const [claim, setClaim] = useState<ClaimState>('idle');
  const utrValid = /^\d{12}$/.test(utr);

  async function submitUtr() {
    if (!utrValid) return;
    setClaim('sending');
    try {
      // Your server records the claim, then matches orderId / amount / UTR against the
      // bank alert before crediting Rupees. Never credit on this request alone.
      // The real endpoint. It records the claim and credits nothing: an operator who
      // can see the bank account approves it, and only then do the Rupees move.
      await api('/deposits', {
        method: 'POST',
        body: JSON.stringify({ orderId, amount, utr }),
      });
      setClaim('sent');
      clearOrder();
      // Off the payment screen and back to the games, where the confirmation is shown
      // as a dialog. This page is the other way into the same flow as the deposit
      // sheet, and both have to end the same way — a player who paid here should not
      // get a quieter acknowledgement than one who paid there.
      router.push(`/?deposited=${encodeURIComponent(utr)}`);
    } catch {
      setClaim('error');
    }
  }

  const mm = String(Math.floor(remaining / 60)).padStart(2, '0');
  const ss = String(remaining % 60).padStart(2, '0');

  return (
    <>
      {/* Amount + timer */}
      <section
        className="relative overflow-hidden rounded-2xl px-5 py-5 text-white"
        style={{
          backgroundImage: 'linear-gradient(118deg, #9333ea 0%, #7e22ce 52%, #581c87 100%)',
        }}
      >
        <span
          aria-hidden
          className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-white/[0.07]"
        />
        <p className="relative text-[13px] font-semibold uppercase tracking-[0.14em] text-white/75">
          Amount to pay
        </p>
        <p className="relative mt-1 text-4xl font-extrabold tabular">{inrExact(amount)}</p>
        {depositCashback(amount) > 0 ? (
          <p className="relative mt-1 text-[13px] font-semibold text-[#f5c451]">
            +{inrExact(depositCashback(amount))} cashback ({depositCashbackPercent(amount)}%) once
            this payment is verified
          </p>
        ) : null}
        <div
          className={`relative mt-3 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[13px] font-semibold tabular ${
            expired
              ? 'bg-red-500/90 text-white'
              : remaining < 60
                ? 'bg-amber-400 text-[#3b2300]'
                : 'bg-white/15 text-white'
          }`}
        >
          <Clock className="h-3.5 w-3.5" />
          {expired ? 'QR expired' : `Valid for ${mm}:${ss}`}
        </div>
      </section>

      {/* QR */}
      <section className="rounded-2xl bg-surface-raised p-5 shadow-[0_1px_0_rgb(var(--line))]">
        <p className="text-center text-[17px] font-extrabold text-ink">Scan with any UPI app</p>
        <p className="mt-0.5 text-center text-[13px] text-ink-muted">
          GPay · PhonePe · Paytm · BHIM
        </p>

        <div className="relative mx-auto mt-4 w-fit rounded-2xl border-2 border-brand/30 bg-white p-3">
          <QRCodeSVG
            value={link}
            size={240}
            level="M"
            marginSize={1}
            bgColor="#ffffff"
            fgColor="#1a1027"
            className={`transition-opacity ${expired ? 'opacity-15 blur-[2px]' : ''}`}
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

        {/* The two things that go wrong when the QR is scanned on the paying device
            itself, rather than from a second one. */}
        <ol className="mt-5 space-y-2 rounded-xl border border-line bg-surface-sunken px-4 py-3 text-center text-[13px] leading-relaxed text-ink-muted">
          <li>
            <b className="text-ink">1.</b> Please use another device to scan the QR code with your
            payment app.
          </li>
          <li>
            <b className="text-ink">2.</b> If you scan the QR code from this device&apos;s gallery,
            the payment amount may be limited (≤ ₹2,000).
          </li>
        </ol>
      </section>

      {/* How to */}
      <section className="rounded-2xl bg-surface-raised p-5 shadow-[0_1px_0_rgb(var(--line))]">
        <p className="mb-3 text-[13px] font-bold uppercase tracking-[0.14em] text-ink-muted">
          How to pay
        </p>
        <ol className="space-y-3">
          {[
            'Open any UPI app and scan the QR, or tap "Pay with UPI app" on your phone.',
            <>
              Pay exactly <b className="text-ink">{inrExact(amount)}</b>. Don&apos;t edit the amount
              or the note.
            </>,
            'Copy the 12-digit UTR (UPI Ref No) from the payment receipt and submit it below.',
          ].map((step, i) => (
            <li key={i} className="flex gap-3 text-[14px] leading-relaxed text-ink-muted">
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-brand-soft text-[13px] font-bold text-brand">
                {i + 1}
              </span>
              <span>{step}</span>
            </li>
          ))}
        </ol>
      </section>

      {/*
        Confirming the payment is the last thing left to do and the one thing a player
        comes back to the screen for, so it is pinned to the bottom of the viewport for
        the whole screen rather than scrolling with it. !mt-0 because this sits among the
        shell's space-y-5 children, and that margin would push a fixed box down too; the
        footer leaves room for the bar through hasOwnActionBar.
      */}
      <section className="fixed inset-x-0 bottom-0 z-30 !mt-0">
        <div className="mx-auto max-w-screen-sm bg-surface-raised shadow-[0_-8px_24px_rgba(16,24,40,0.12)]">
          {/* The brand seam from the header, reused to lift the bar off the page. */}
          <span
            aria-hidden
            className="block h-[3px] w-full"
            style={{
              backgroundImage:
                'linear-gradient(90deg, #9333ea 0%, #e6aa28 48%, #e6aa28 52%, #9333ea 100%)',
            }}
          />

          <div className="safe-bottom px-4 pb-3 pt-3">
            {claim === 'sent' ? (
              <div className="flex items-center gap-3 rounded-xl bg-brand-soft px-4 py-3">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand text-white">
                  <Check className="h-5 w-5" />
                </span>
                <p className="text-[13px] leading-snug text-ink-muted">
                  <b className="block text-[15px] text-ink">UTR submitted</b>
                  Rupees are credited once the payment is verified.
                </p>
              </div>
            ) : (
              <>
                <div className="flex items-baseline justify-between gap-3">
                  <label htmlFor="utr" className="text-[15px] font-bold text-ink">
                    Once paid, enter the UTR
                  </label>
                  <span
                    className={`shrink-0 text-[12px] font-bold tabular ${
                      utrValid ? 'text-brand' : 'text-ink-muted'
                    }`}
                  >
                    {utr.length}/12
                  </span>
                </div>

                <div className="mt-2 flex items-stretch gap-2">
                  <div className="relative min-w-0 flex-1">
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
                      aria-describedby="utr-hint"
                      className={`w-full rounded-xl border-2 bg-surface-sunken py-3 pl-3.5 pr-10 text-[17px] font-bold tracking-[0.14em] tabular text-ink outline-none transition-colors placeholder:font-normal placeholder:tracking-normal placeholder:text-ink-muted focus:bg-surface-raised ${
                        claim === 'error'
                          ? 'border-red-500'
                          : utrValid
                            ? 'border-brand'
                            : 'border-line focus:border-brand'
                      }`}
                    />
                    {utrValid ? (
                      <Check
                        aria-hidden
                        className="pointer-events-none absolute right-3 top-1/2 h-5 w-5 -translate-y-1/2 text-brand"
                      />
                    ) : null}
                  </div>
                  <button
                    type="button"
                    disabled={!utrValid || claim === 'sending'}
                    onClick={() => void submitUtr()}
                    className="btn-primary shrink-0 gap-2 px-5 text-[16px]"
                  >
                    {claim === 'sending' ? <Loader2 className="h-5 w-5 animate-spin" /> : null}
                    Confirm
                  </button>
                </div>

                <p
                  id="utr-hint"
                  className={`mt-1.5 flex items-center gap-1.5 text-[12px] ${
                    claim === 'error' ? 'text-red-500' : 'text-ink-muted'
                  }`}
                >
                  {claim === 'error' ? null : <ShieldCheck className="h-3.5 w-3.5 shrink-0" />}
                  {claim === 'error'
                    ? "Couldn't submit. Check your connection and try again."
                    : '12 digits — the "UPI Ref No" on your payment receipt.'}
                </p>
              </>
            )}
          </div>
        </div>
      </section>
    </>
  );
}

/* ------------------------------------------------------------------------------------ */

function PageShell({ children, onBack }: { children: React.ReactNode; onBack?: () => void }) {
  return (
    // `bare`: this screen hides the tab bar, so it must also drop the room
    // `main > *` leaves for one — otherwise the page scrolls past its own bottom bar.
    <div className="bare min-h-dvh">
      {/* Pinned: the way out of a payment should not require scrolling back up. */}
      <div className="sticky top-0 z-30">
        <GradientHeader title="Pay via UPI" onBack={onBack} />
      </div>
      <div className="safe-bottom mx-auto max-w-screen-sm space-y-5 px-4 pb-8 pt-5">{children}</div>
    </div>
  );
}

function Notice({ title, body }: { title: string; body: string }) {
  return (
    <section className="rounded-2xl bg-surface-raised p-6 text-center shadow-[0_1px_0_rgb(var(--line))]">
      <p className="text-[19px] font-extrabold text-ink">{title}</p>
      <p className="mt-1 text-[14px] text-ink-muted">{body}</p>
      <Link href="/wallet/deposit" className="btn-primary mt-5 inline-block px-6 py-3 text-[15px]">
        Back to deposit
      </Link>
    </section>
  );
}

function Spinner() {
  return (
    <div className="grid h-72 place-items-center">
      <Loader2 className="h-8 w-8 animate-spin text-brand" />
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
      // Clipboard can be blocked (http, iframe); the value is still visible to copy by hand.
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

/* sessionStorage can be missing or throw (private mode, blocked storage): every call is guarded. */

function loadOrder(amount: number): UpiOrder | null {
  try {
    const saved = JSON.parse(sessionStorage.getItem(STORE_KEY) ?? 'null') as UpiOrder | null;
    if (saved && saved.amount === amount && saved.expiresAt > Date.now()) return saved;
  } catch {
    /* fall through to a fresh order */
  }
  return null;
}

function saveOrder(order: UpiOrder) {
  try {
    sessionStorage.setItem(STORE_KEY, JSON.stringify(order));
  } catch {
    /* the order still works, it just won't survive a refresh */
  }
  return order;
}

function clearOrder() {
  try {
    sessionStorage.removeItem(STORE_KEY);
  } catch {
    /* nothing to do */
  }
}

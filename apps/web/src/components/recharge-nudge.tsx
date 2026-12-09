'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Gift, X } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { formatRupees } from '@/lib/format';
import { CASHBACK_TIERS, depositCashback, inrExact } from '@/lib/upi';

/** A balance under this has nothing much left to play with. */
const NUDGE_BELOW = 30;

/** How long "no more reminders today" lasts. */
const QUIET_MS = 24 * 60 * 60 * 1000;

const STORAGE_KEY = 'gz-recharge-nudge-until';

/** Let the lobby paint before anything covers it. */
const APPEAR_AFTER_MS = 800;

/**
 * The bonus chart, smallest deposit first, so the ladder reads the way a deposit grows.
 * Each row is the figure a player would actually deposit and what it actually pays, both
 * taken from the same table the deposit screen prices against — a row here can never
 * promise a bonus the wallet would not credit.
 */
const ROWS = [...CASHBACK_TIERS].reverse().map((tier) => ({
  amount: tier.from,
  percent: tier.percent,
  bonus: depositCashback(tier.from),
}));

/** Whether the player has asked not to see this for the day. */
function suppressed(): boolean {
  try {
    const until = Number(localStorage.getItem(STORAGE_KEY) ?? '0');
    return Number.isFinite(until) && until > Date.now();
  } catch {
    // Private mode, or storage disabled. Nothing is remembered, so nothing is suppressed.
    return false;
  }
}

/**
 * Keeps the nudge quiet, used from outside when a player has just paid.
 *
 * Somebody who has submitted a payment still has a low balance — the Rupees do not
 * move until an operator approves the claim — so without this the nudge would open a
 * minute later and ask them to top up the account they have just topped up. That is
 * the single worst moment this prompt could choose.
 */
export function quietenRechargeNudge(): void {
  setSuppressed(true);
}

function setSuppressed(quiet: boolean) {
  try {
    if (quiet) localStorage.setItem(STORAGE_KEY, String(Date.now() + QUIET_MS));
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Not being able to remember the preference is not worth interrupting anyone over.
  }
}

/**
 * The low-balance prompt.
 *
 * Shown once on reaching the lobby with almost nothing left, and only to someone signed
 * in — a visitor with no account has no balance to be low. Closing it without ticking
 * the box brings it back next time, which is the point of it; ticking the box buys a
 * day's quiet, kept on the device rather than the account because it is a preference
 * about this browser and not a fact about the player.
 *
 * It states the bands and what each pays, and nothing else. Every bonus shown is one the
 * deposit screen would price identically. Nothing here may suggest that depositing is a
 * way to be paid, or that a cashback is winnings.
 */
export function RechargeNudge() {
  const { player, loading } = useAuth();
  const [open, setOpen] = useState(false);
  const [quiet, setQuiet] = useState(false);

  const low = Boolean(player) && Number(player?.balance ?? '0') < NUDGE_BELOW;

  useEffect(() => {
    if (loading || !low || suppressed()) return;
    const timer = setTimeout(() => setOpen(true), APPEAR_AFTER_MS);
    return () => clearTimeout(timer);
  }, [loading, low]);

  // Escape closes it, and the page behind does not scroll under it.
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && setOpen(false);
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (!open || !player) return null;

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center px-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="recharge-nudge-title"
    >
      <button
        type="button"
        aria-label="Close"
        onClick={() => setOpen(false)}
        className="absolute inset-0 bg-black/55 backdrop-blur-[2px]"
      />

      <div className="relative flex max-h-[82dvh] w-full max-w-sm flex-col overflow-hidden rounded-3xl bg-surface-raised shadow-2xl">
        <button
          type="button"
          onClick={() => setOpen(false)}
          aria-label="Close"
          className="absolute right-3 top-3 z-10 grid h-9 w-9 place-items-center rounded-full bg-black/20 text-white"
        >
          <X className="h-5 w-5" />
        </button>

        <div
          className="relative shrink-0 px-6 pb-5 pt-6 text-center text-white"
          style={{
            backgroundImage: 'linear-gradient(118deg, #059669 0%, #10b981 55%, #34d399 100%)',
          }}
        >
          <Gift aria-hidden className="absolute -right-4 -top-4 h-24 w-24 text-white/20" />
          <p
            id="recharge-nudge-title"
            className="relative text-[21px] font-extrabold leading-tight"
          >
            Deposit bonus
          </p>
          <p className="relative mt-1 text-[13px] text-white/90">
            The more you add, the more comes back
          </p>
          <p className="relative mt-2 inline-block rounded-full bg-black/20 px-3 py-1 text-[12px] font-semibold">
            You hold {formatRupees(player.balance)}
          </p>
        </div>

        {/* The chart. Scrolls on its own so the checkbox below stays reachable on a
            short screen rather than being pushed off the bottom of the dialog. */}
        <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto px-4 py-4">
          {ROWS.map((row) => (
            <div key={row.amount} className="rounded-2xl border border-line bg-surface p-3.5">
              <div className="flex items-baseline justify-between gap-3">
                <p className="text-[15px] font-bold text-ink">
                  Deposit <span className="text-brand">{inrExact(row.amount)}</span>
                </p>
                <p className="shrink-0 text-[15px] font-extrabold text-game-green">
                  + {inrExact(row.bonus)}
                </p>
              </div>
              <p className="mt-0.5 text-[12px] leading-snug text-ink-muted">
                Deposit {inrExact(row.amount)} and {row.percent}% comes back as bonus Rupees —{' '}
                {formatRupees(String(row.amount + row.bonus))} in total.
              </p>
              <Link
                href={`/wallet/deposit?amount=${row.amount}&from=/`}
                onClick={() => setOpen(false)}
                className="mt-2.5 block rounded-xl border-2 border-brand py-2 text-center text-[14px] font-bold text-brand"
              >
                Deposit
              </Link>
            </div>
          ))}
        </div>

        <div className="shrink-0 border-t border-line px-5 py-3.5">
          <label className="flex items-center justify-center gap-2 text-[13px] text-ink-muted">
            <input
              type="checkbox"
              checked={quiet}
              onChange={(event) => {
                // Written on tick rather than on close, so the choice survives a player
                // who ticks it and then navigates away without closing the dialog.
                setQuiet(event.target.checked);
                setSuppressed(event.target.checked);
              }}
              className="h-4 w-4 accent-[rgb(var(--brand))]"
            />
            No more reminders today
          </label>
        </div>
      </div>
    </div>
  );
}

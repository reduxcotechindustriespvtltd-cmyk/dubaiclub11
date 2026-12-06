'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Gift, X } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { formatRupees } from '@/lib/format';
import { DEPOSIT_CASHBACK_PERCENT, MIN_DEPOSIT, inrExact } from '@/lib/upi';

/** A balance under this has nothing much left to play with. */
const NUDGE_BELOW = 30;

/** How long "don't show this today" lasts. */
const QUIET_MS = 24 * 60 * 60 * 1000;

const STORAGE_KEY = 'gz-recharge-nudge-until';

/** Let the lobby paint before anything covers it. */
const APPEAR_AFTER_MS = 800;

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
 * It states the offer and the minimum and nothing else. Nothing here may suggest that
 * depositing is a way to be paid, or that a cashback is winnings.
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

      <div className="relative w-full max-w-sm overflow-hidden rounded-3xl bg-surface-raised shadow-2xl">
        <button
          type="button"
          onClick={() => setOpen(false)}
          aria-label="Close"
          className="absolute right-3 top-3 z-10 grid h-9 w-9 place-items-center rounded-full bg-black/20 text-white"
        >
          <X className="h-5 w-5" />
        </button>

        <div
          className="relative px-6 pb-6 pt-7 text-center text-white"
          style={{
            backgroundImage: 'linear-gradient(118deg, #b8860f 0%, #e0a92e 55%, #f5c451 100%)',
          }}
        >
          <Gift aria-hidden className="absolute -right-4 -top-4 h-28 w-28 text-white/20" />
          <span className="relative mx-auto grid h-14 w-14 place-items-center rounded-full bg-white/25">
            <Gift className="h-7 w-7" />
          </span>
          <p className="relative mt-3 text-[26px] font-extrabold leading-tight">
            {DEPOSIT_CASHBACK_PERCENT}% cashback
          </p>
          <p className="relative mt-1 text-[14px] text-white/90">on every deposit</p>
        </div>

        <div className="px-6 pb-6 pt-5 text-center">
          <p id="recharge-nudge-title" className="text-[17px] font-extrabold text-ink">
            You&apos;re down to {formatRupees(player.balance)} Rupees
          </p>
          <p className="mt-1.5 text-[14px] leading-relaxed text-ink-muted">
            Recharge to keep playing and we&apos;ll add {DEPOSIT_CASHBACK_PERCENT}% on top. Deposits
            start at {inrExact(MIN_DEPOSIT)}.
          </p>

          <Link
            href="/wallet/deposit"
            onClick={() => setOpen(false)}
            className="btn-primary mt-5 w-full py-3.5 text-[16px]"
          >
            Recharge now
          </Link>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="mt-2 w-full py-2.5 text-[14px] font-semibold text-ink-muted"
          >
            Maybe later
          </button>

          <label className="mt-2 flex items-center justify-center gap-2 text-[13px] text-ink-muted">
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
            Don&apos;t show this again today
          </label>
        </div>
      </div>
    </div>
  );
}

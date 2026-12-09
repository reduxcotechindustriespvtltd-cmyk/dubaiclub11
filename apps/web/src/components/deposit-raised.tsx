'use client';

import { useEffect, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { quietenRechargeNudge } from '@/components/recharge-nudge';

/**
 * What a player sees the moment after they submit a payment reference.
 *
 * It appears here, on the home screen, rather than on the page they just left: the
 * payment sheet is closing and the screen behind it is changing, and a message shown
 * during that is a message half of them will not read. Landing somewhere settled and
 * being told there is what makes it stick.
 *
 * Deliberately a dialog rather than a banner. Submitting a reference is the one thing
 * on this platform a player does with their own money, and a strip of green at the
 * top of a page full of game tiles is not an acknowledgement — it is decoration they
 * will scroll past and then ask support about.
 *
 * The reference is read from the address bar and then taken out of it. The news is
 * worth telling once: without that, every return to this page through the back
 * button announces the same deposit again.
 */
export function DepositRaised() {
  const [utr, setUtr] = useState<string | null>(null);

  useEffect(() => {
    const submitted = new URLSearchParams(window.location.search).get('deposited');
    if (!submitted) return;
    setUtr(submitted);
    // The balance is still low — the Rupees do not move until the claim is approved —
    // so without this the top-up prompt opens over this one a minute from now.
    quietenRechargeNudge();
    window.history.replaceState(null, '', window.location.pathname);
  }, []);

  if (!utr) return null;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center px-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="deposit-raised-title"
    >
      <button
        type="button"
        aria-label="Close"
        onClick={() => setUtr(null)}
        className="absolute inset-0 bg-black/55 backdrop-blur-[2px]"
      />

      <div className="relative w-full max-w-sm rounded-3xl bg-surface p-6 text-center shadow-2xl">
        <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-game-green/15 text-game-green">
          <CheckCircle2 className="h-9 w-9" />
        </span>

        <h2 id="deposit-raised-title" className="mt-4 text-[20px] font-extrabold tracking-tight">
          Your request is raised
        </h2>

        <p className="mt-2 text-[15px] leading-relaxed text-ink-muted">
          The amount will be reflected in your wallet within 30 minutes.
        </p>

        <p className="mt-3 text-[13px] text-ink-muted">
          Reference <span className="font-bold tracking-wider text-ink">{utr}</span>
        </p>

        <button
          type="button"
          onClick={() => setUtr(null)}
          className="btn-primary mt-5 w-full py-3.5 text-[16px]"
        >
          Got it
        </button>
      </div>
    </div>
  );
}

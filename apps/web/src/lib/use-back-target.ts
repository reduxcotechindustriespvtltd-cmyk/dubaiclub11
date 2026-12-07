'use client';

import { useEffect, useState } from 'react';

/**
 * Where a screen's back arrow should go.
 *
 * The wallet screens are reached from more than one place — the wallet, the account
 * page, the low-balance prompt — and `router.back()` is no good here: the deposit flow
 * steps forward into its own UPI screen, so "back" would walk a player into a payment
 * they just left. Instead the screen that linked in says where it came from, in a
 * `?from=` parameter, and anything else falls back to `fallback`.
 *
 * Read from `window.location` in an effect rather than with `useSearchParams`, which
 * would force a Suspense boundary on a page that otherwise prerenders fine. The value
 * is only ever wanted on a tap, never on the first paint.
 */
export function useBackTarget(fallback: string): string {
  const [target, setTarget] = useState(fallback);

  useEffect(() => {
    const from = new URLSearchParams(window.location.search).get('from');
    // A path on this site and nothing else: a full URL here would be an open redirect
    // dressed up as a back button.
    if (from && from.startsWith('/') && !from.startsWith('//')) setTarget(from);
  }, []);

  return target;
}

/**
 * A whole-number query parameter, read the same way and for the same reason.
 *
 * Returns null until the browser has been read, so a caller can tell "no parameter"
 * from "not looked yet" and avoid overwriting something the player has already typed.
 */
export function useNumberParam(name: string): number | null {
  const [value, setValue] = useState<number | null>(null);

  useEffect(() => {
    const raw = new URLSearchParams(window.location.search).get(name);
    const parsed = Number(String(raw ?? '').replace(/[^\d]/g, ''));
    if (parsed > 0) setValue(parsed);
  }, [name]);

  return value;
}

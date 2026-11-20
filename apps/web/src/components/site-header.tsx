'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { formatCoins } from '@/lib/format';
import { BrandMark, CoinIcon } from './icons';

/** The auth screens bring their own header and have no use for the site's chrome. */
const BARE_ROUTES = ['/login', '/register'];

/**
 * Brand on the left, and on the right the one thing that matters: a balance, or the two
 * ways in. The sound and theme switches live on the account screen — carrying them here
 * too pushed the bar past the width of a phone and clipped whatever came last.
 */
export function SiteHeader() {
  const { player, loading } = useAuth();
  const pathname = usePathname();

  if (BARE_ROUTES.includes(pathname)) return null;

  return (
    <header className="sticky top-0 z-20 flex items-center justify-between gap-3 bg-surface-raised px-4 py-2.5 shadow-[0_1px_0_rgb(var(--line))]">
      <Link href="/" className="flex min-w-0 items-center gap-2">
        <BrandMark className="h-8 w-8 shrink-0" />
        <span className="truncate text-[18px] font-extrabold tracking-tight text-brand">
          GameZone
        </span>
      </Link>

      <div className="flex shrink-0 items-center gap-2">
        {loading ? (
          <div className="skeleton h-9 w-28 rounded-full" />
        ) : player ? (
          <Link
            href="/wallet"
            data-testid="balance"
            className="flex items-center gap-1.5 rounded-full border border-brand/30 bg-brand-soft py-1.5 pl-3 pr-1.5 text-sm font-bold tabular text-brand"
          >
            <CoinIcon className="h-[17px] w-[17px]" />
            {formatCoins(player.balance)}
            <span
              aria-hidden
              className="grid h-6 w-6 place-items-center rounded-full bg-brand text-white"
            >
              +
            </span>
          </Link>
        ) : (
          <>
            <Link
              href="/login"
              className="whitespace-nowrap rounded-md border border-line px-3.5 py-2 text-sm font-bold text-ink"
            >
              Log in
            </Link>
            <Link
              href="/register"
              className="whitespace-nowrap rounded-md px-3.5 py-2 text-sm font-bold text-white"
              style={{
                backgroundImage:
                  'linear-gradient(100deg, rgb(var(--brand-from)), rgb(var(--brand-to)))',
              }}
            >
              Register
            </Link>
          </>
        )}
      </div>
    </header>
  );
}

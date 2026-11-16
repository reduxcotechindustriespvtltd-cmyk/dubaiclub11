'use client';

import Link from 'next/link';
import { useAuth } from '@/lib/auth-context';
import { formatCoins } from '@/lib/format';
import { ThemeToggle } from './theme-toggle';

export function SiteHeader() {
  const { player, loading } = useAuth();

  return (
    <header className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-line bg-surface/95 px-4 py-3 backdrop-blur">
      <Link href="/" className="text-lg font-bold tracking-tight">
        Game<span className="text-game-violet">Zone</span>
      </Link>

      <div className="flex items-center gap-2">
        <ThemeToggle />
        {loading ? (
          <div className="h-8 w-24 animate-pulse rounded-full bg-surface-raised" />
        ) : player ? (
          <Link
            href="/wallet"
            data-testid="balance"
            className="flex items-center gap-1.5 rounded-full bg-surface-raised px-3 py-1.5 text-sm font-semibold tabular"
          >
            <span aria-hidden>🪙</span>
            {formatCoins(player.balance)}
          </Link>
        ) : (
          <Link
            href="/login"
            className="rounded-full bg-game-violet px-4 py-1.5 text-sm font-semibold text-white"
          >
            Sign in
          </Link>
        )}
      </div>
    </header>
  );
}

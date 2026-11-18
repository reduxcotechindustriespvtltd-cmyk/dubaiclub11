'use client';

import Link from 'next/link';
import { useAuth } from '@/lib/auth-context';
import { formatCoins } from '@/lib/format';
import { BrandMark, CoinIcon } from './icons';
import { SoundToggle } from './sound-toggle';
import { ThemeToggle } from './theme-toggle';

export function SiteHeader() {
  const { player, loading } = useAuth();

  return (
    <header className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-line bg-surface/85 px-4 py-3 backdrop-blur-md">
      <Link href="/" className="flex items-center gap-2">
        <BrandMark className="h-8 w-8" />
        <span className="text-lg font-extrabold tracking-tight">
          Game<span className="text-game-violet">Zone</span>
        </span>
      </Link>

      <div className="flex items-center gap-2">
        <SoundToggle />
        <ThemeToggle />
        {loading ? (
          <div className="skeleton h-9 w-28 rounded-full" />
        ) : player ? (
          <Link
            href="/wallet"
            data-testid="balance"
            className="flex items-center gap-1.5 rounded-full border border-line bg-surface-raised py-1.5 pl-3 pr-1.5 text-sm font-bold tabular"
          >
            <CoinIcon className="h-[17px] w-[17px] text-game-gold" />
            {formatCoins(player.balance)}
            <span
              aria-hidden
              className="grid h-6 w-6 place-items-center rounded-full bg-game-violet text-white"
            >
              +
            </span>
          </Link>
        ) : (
          <Link href="/login" className="btn-primary px-4 py-1.5 text-sm">
            Sign in
          </Link>
        )}
      </div>
    </header>
  );
}

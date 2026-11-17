'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const ITEMS = [
  { href: '/', label: 'Lobby', icon: '🏠' },
  { href: '/games/colour/1m', label: 'Colour', icon: '🎨' },
  { href: '/missions', label: 'Missions', icon: '🎯' },
  { href: '/leaderboard', label: 'Ranks', icon: '🏆' },
  { href: '/wallet', label: 'Wallet', icon: '🪙' },
  { href: '/profile', label: 'Profile', icon: '👤' },
];

export function BottomNav() {
  const pathname = usePathname();

  return (
    <nav className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface-raised/95 backdrop-blur-md">
      <ul className="mx-auto flex max-w-screen-sm">
        {ITEMS.map((item) => {
          const active = item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);
          return (
            <li key={item.href} className="flex-1">
              <Link
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={`flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium transition-colors ${
                  active ? 'text-game-violet' : 'text-ink-muted'
                }`}
              >
                <span
                  aria-hidden
                  className={`grid h-7 w-10 place-items-center rounded-full text-lg leading-none transition-colors ${
                    active ? 'bg-game-violet/15' : ''
                  }`}
                >
                  {item.icon}
                </span>
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

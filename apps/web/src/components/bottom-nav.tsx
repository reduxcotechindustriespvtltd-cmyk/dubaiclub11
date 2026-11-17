'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  ColourIcon,
  HomeIcon,
  MissionsIcon,
  ProfileIcon,
  RanksIcon,
  WalletIcon,
} from './icons';

const ITEMS = [
  { href: '/', label: 'Lobby', Icon: HomeIcon },
  { href: '/games/colour/1m', label: 'Colour', Icon: ColourIcon },
  { href: '/missions', label: 'Missions', Icon: MissionsIcon },
  { href: '/leaderboard', label: 'Ranks', Icon: RanksIcon },
  { href: '/wallet', label: 'Wallet', Icon: WalletIcon },
  { href: '/profile', label: 'Profile', Icon: ProfileIcon },
];

export function BottomNav() {
  const pathname = usePathname();

  return (
    <nav className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface-raised/92 backdrop-blur-xl">
      <ul className="mx-auto flex max-w-screen-sm">
        {ITEMS.map((item) => {
          const active = item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);
          return (
            <li key={item.href} className="flex-1">
              <Link
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={`flex flex-col items-center gap-1 py-2.5 text-[10px] font-semibold tracking-wide transition-colors ${
                  active ? 'text-game-violet' : 'text-ink-muted'
                }`}
              >
                <span
                  className={`grid h-7 w-11 place-items-center rounded-full transition-colors ${
                    active ? 'bg-game-violet/15' : ''
                  }`}
                >
                  <item.Icon className="h-[19px] w-[19px]" />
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

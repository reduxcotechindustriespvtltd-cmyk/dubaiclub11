'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Coins, House, Target, Trophy, UserRound } from 'lucide-react';

/** The auth screens bring their own header and have no use for the site's chrome. */
const BARE_ROUTES = ['/login', '/register'];

const LEFT = [
  { href: '/', label: 'Home', Icon: House },
  { href: '/missions', label: 'Activity', Icon: Target },
];

const RIGHT = [
  { href: '/leaderboard', label: 'Ranks', Icon: Trophy },
  { href: '/profile', label: 'Account', Icon: UserRound },
];

export function BottomNav() {
  const pathname = usePathname();

  if (BARE_ROUTES.includes(pathname)) return null;

  const isActive = (href: string) => (href === '/' ? pathname === '/' : pathname.startsWith(href));

  return (
    <nav className="safe-bottom fixed inset-x-0 bottom-0 z-30 bg-surface-raised shadow-[0_-1px_0_rgb(var(--line))]">
      <div className="mx-auto flex max-w-screen-sm items-end">
        {LEFT.map((item) => (
          <Tab key={item.href} {...item} active={isActive(item.href)} />
        ))}

        {/* The raised middle button: the one place coins are given away. */}
        <div className="relative flex-1">
          <Link
            href="/wallet"
            className="absolute -top-7 left-1/2 flex w-[5.5rem] -translate-x-1/2 flex-col items-center"
          >
            <span
              className="grid h-14 w-14 place-items-center rounded-full text-white shadow-[0_6px_16px_rgba(232,90,80,0.45)]"
              style={{
                backgroundImage:
                  'linear-gradient(140deg, rgb(var(--brand-from)), rgb(var(--brand-to)))',
              }}
            >
              <Coins className="h-7 w-7" />
            </span>
            <span className="mt-1 whitespace-nowrap text-[11px] font-bold text-brand">
              Free coins
            </span>
          </Link>
        </div>

        {RIGHT.map((item) => (
          <Tab key={item.href} {...item} active={isActive(item.href)} />
        ))}
      </div>
    </nav>
  );
}

function Tab({
  href,
  label,
  Icon,
  active,
}: {
  href: string;
  label: string;
  Icon: typeof House;
  active: boolean;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? 'page' : undefined}
      className={`flex flex-1 flex-col items-center gap-1 py-2.5 text-[11px] font-semibold transition-colors ${
        active ? 'text-brand' : 'text-ink-muted'
      }`}
    >
      <Icon className="h-[22px] w-[22px]" />
      {label}
    </Link>
  );
}

'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { isBareRoute } from '@/lib/chrome';
import { Gift, House, Target, UserRound } from 'lucide-react';
import { WheelBadge } from './wheel-art';
import { useAuth } from '@/lib/auth-context';
import { useAuthSheet } from './auth-sheet';


const LEFT = [
  { href: '/', label: 'Home', Icon: House },
  { href: '/missions', label: 'Activity', Icon: Target },
];

const RIGHT = [{ href: '/promotion', label: 'Promotion', Icon: Gift }];

export function BottomNav() {
  const pathname = usePathname();
  const { player, loading } = useAuth();
  const { openLogin } = useAuthSheet();

  if (isBareRoute(pathname)) return null;

  const isActive = (href: string) => (href === '/' ? pathname === '/' : pathname.startsWith(href));

  return (
    <nav className="safe-bottom fixed inset-x-0 bottom-0 z-30 bg-surface-raised shadow-[0_-1px_0_rgb(var(--line))]">
      <div className="mx-auto flex max-w-screen-sm items-stretch">
        {LEFT.map((item) => (
          <Tab key={item.href} {...item} active={isActive(item.href)} />
        ))}

        {/* The raised middle button: the invite wheel. Its own fixed column, so it
            cannot sit on top of the tabs beside it. */}
        <div className="relative w-[4.75rem] shrink-0">
          <Link
            href="/wheel"
            aria-label="Invite wheel"
            className="absolute inset-x-0 -top-5 flex flex-col items-center"
          >
            <WheelBadge className="h-12 w-12 drop-shadow-[0_6px_14px_rgba(220,38,38,0.45)]" />
            <span className="mt-1 whitespace-nowrap text-[10px] font-bold text-[#dc2626]">
              Invite wheel
            </span>
          </Link>
        </div>

        {RIGHT.map((item) => (
          <Tab key={item.href} {...item} active={isActive(item.href)} />
        ))}

        {player || loading ? (
          <Tab href="/profile" label="Account" Icon={UserRound} active={isActive('/profile')} />
        ) : (
          <Tab
            label="Account"
            Icon={UserRound}
            active={false}
            onClick={() => openLogin('/profile', 'your account', 'area')}
          />
        )}
      </div>
    </nav>
  );
}

function Tab({
  href,
  label,
  Icon,
  active,
  onClick,
}: {
  href?: string;
  label: string;
  Icon: typeof House;
  active: boolean;
  /** Given instead of `href` when the tab has to ask for a sign-in first. */
  onClick?: () => void;
}) {
  const className = `flex min-w-0 flex-1 flex-col items-center gap-1 px-1 py-2 text-[11px] font-semibold transition-colors ${
    active ? 'text-brand' : 'text-ink-muted'
  }`;
  const inner = (
    <>
      <Icon className="h-[22px] w-[22px] shrink-0" />
      <span className="max-w-full truncate">{label}</span>
    </>
  );

  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={className}>
        {inner}
      </button>
    );
  }

  return (
    <Link href={href as string} aria-current={active ? 'page' : undefined} className={className}>
      {inner}
    </Link>
  );
}

'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { hasOwnActionBar, hidesBottomNav, isBareRoute } from '@/lib/chrome';
import { COIN_NOTICE } from '@gamezone/shared';

const LINKS = [
  { href: '/help/terms', label: 'Terms' },
  { href: '/help/privacy', label: 'Privacy' },
  { href: '/help/fairness', label: 'Provably fair' },
  { href: '/verify', label: 'Verify a round' },
  { href: '/help', label: 'Help' },
];



export function SiteFooter() {
  const pathname = usePathname();

  if (isBareRoute(pathname)) return null;

  return (
    <footer
      // The deep bottom padding is room for whatever is pinned to the bottom of the
      // viewport: the tab bar, or a screen's own action bar, which is taller. With
      // neither, it is just a hole under the last link, so it shrinks to normal spacing.
      className={`mt-8 border-t border-line px-4 pt-6 text-xs text-ink-muted ${
        hasOwnActionBar(pathname)
          ? 'pb-[calc(10rem+env(safe-area-inset-bottom,0px))]'
          : hidesBottomNav(pathname)
            ? 'pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))]'
            : 'pb-[calc(6.5rem+env(safe-area-inset-bottom,0px))]'
      }`}
    >
      {/* Required notice. It appears here, on the signup screen and in the Terms. */}
      {/* <p className="mb-3 leading-relaxed">{COIN_NOTICE}</p> */}
      <p className="mb-3 font-semibold">You must be 18 or older to play.</p>
      <nav className="flex flex-wrap gap-x-4 gap-y-2">
        {LINKS.map((link) => (
          <Link key={link.href} href={link.href} className="underline underline-offset-2">
            {link.label}
          </Link>
        ))}
      </nav>
    </footer>
  );
}

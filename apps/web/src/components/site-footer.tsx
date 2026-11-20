'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { COIN_NOTICE } from '@gamezone/shared';

const LINKS = [
  { href: '/help/terms', label: 'Terms' },
  { href: '/help/privacy', label: 'Privacy' },
  { href: '/help/fairness', label: 'Provably fair' },
  { href: '/verify', label: 'Verify a round' },
  { href: '/help', label: 'Help' },
];


/** The auth screens bring their own header and have no use for the site's chrome. */
const BARE_ROUTES = ['/login', '/register'];

export function SiteFooter() {
  const pathname = usePathname();

  if (BARE_ROUTES.includes(pathname)) return null;

  return (
    <footer className="mt-8 border-t border-line px-4 py-6 text-xs text-ink-muted">
      {/* Required notice. It appears here, on the signup screen and in the Terms. */}
      <p className="mb-3 leading-relaxed">{COIN_NOTICE}</p>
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

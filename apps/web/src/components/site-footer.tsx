import Link from 'next/link';
import { COIN_NOTICE } from '@gamezone/shared';

export function SiteFooter() {
  return (
    <footer className="border-t border-line px-4 py-6 text-xs text-ink-muted">
      {/* Required notice. It appears here, on the signup screen and in the Terms. */}
      <p className="mb-3 leading-relaxed">{COIN_NOTICE}</p>
      <p className="mb-3">You must be 18 or older to play.</p>
      <nav className="flex flex-wrap gap-x-4 gap-y-2">
        <Link href="/help/terms" className="underline underline-offset-2">
          Terms
        </Link>
        <Link href="/help/privacy" className="underline underline-offset-2">
          Privacy
        </Link>
        <Link href="/help/fairness" className="underline underline-offset-2">
          Provably fair
        </Link>
        <Link href="/verify" className="underline underline-offset-2">
          Verify a round
        </Link>
        <Link href="/help" className="underline underline-offset-2">
          Help
        </Link>
      </nav>
    </footer>
  );
}

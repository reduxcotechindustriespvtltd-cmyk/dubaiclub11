'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ChevronLeft } from 'lucide-react';
import { BrandMark } from './icons';

/**
 * The frame both auth screens share: a coral header carrying the brand and the page's
 * purpose, with the form on the page's own surface below it.
 */
export function AuthScreen({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: React.ReactNode;
  children: React.ReactNode;
}) {
  const router = useRouter();

  return (
    <div className="bare">
      <header
        className="px-4 pb-8 pt-3 text-white"
        style={{
          backgroundImage:
            'linear-gradient(100deg, rgb(var(--brand-from)), rgb(var(--brand-to)))',
        }}
      >
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => router.back()}
            aria-label="Go back"
            className="-ml-1 grid h-9 w-9 place-items-center rounded-full"
          >
            <ChevronLeft className="h-6 w-6" />
          </button>
          <Link href="/" className="flex items-center gap-2" aria-label="Dubai Club home">
            <BrandMark className="h-7 w-7" />
            <span className="text-lg font-extrabold tracking-tight">Dubai Club</span>
          </Link>
          <span className="h-9 w-9" aria-hidden />
        </div>

        <h1 className="mt-5 text-2xl font-bold">{title}</h1>
        <p className="mt-1.5 text-sm leading-snug text-white/90">{subtitle}</p>
      </header>

      <div className="px-4 py-6">{children}</div>
    </div>
  );
}

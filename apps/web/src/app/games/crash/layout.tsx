import type { Metadata } from 'next';

// Metadata only. The screen itself is a client component and cannot export this, so the
// segment carries its own title, description and canonical here instead of inheriting
// the site-wide ones and giving every URL the same entry in a result page.
export const metadata: Metadata = {
  title: 'Crash Game Online',
  description:
    'Skyward is a crash game: the multiplier climbs and you cash out before it falls. Every round’s result is fixed by a published hash chain before play opens, so it can be checked afterwards.',
  alternates: { canonical: '/games/crash' },
  openGraph: {
    title: 'Crash Game Online',
    description:
      'Skyward is a crash game: the multiplier climbs and you cash out before it falls. Every round’s result is fixed by a published hash chain before play opens, so it can be checked afterwards.',
    url: '/games/crash',
  },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}

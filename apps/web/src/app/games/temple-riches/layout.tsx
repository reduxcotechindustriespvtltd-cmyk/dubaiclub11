import type { Metadata } from 'next';

// Metadata only. The screen itself is a client component and cannot export this, so the
// segment carries its own title, description and canonical here instead of inheriting
// the site-wide ones and giving every URL the same entry in a result page.
export const metadata: Metadata = {
  title: 'Temple Riches Slot',
  description:
    'Five reels and twenty lines, so a spin covers nearly the whole board. Paytable published in full.',
  alternates: { canonical: '/games/temple-riches' },
  openGraph: {
    title: 'Temple Riches Slot',
    description:
      'Five reels and twenty lines, so a spin covers nearly the whole board. Paytable published in full.',
    url: '/games/temple-riches',
  },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}

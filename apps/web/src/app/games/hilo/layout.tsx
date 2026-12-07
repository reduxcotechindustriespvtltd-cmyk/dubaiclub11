import type { Metadata } from 'next';

// Metadata only. The screen itself is a client component and cannot export this, so the
// segment carries its own title, description and canonical here instead of inheriting
// the site-wide ones and giving every URL the same entry in a result page.
export const metadata: Metadata = {
  title: 'Hi-Lo Card Game',
  description:
    'Call the next card higher, lower or the same. Priced off the card already face up, with the whole grid published.',
  alternates: { canonical: '/games/hilo' },
  openGraph: {
    title: 'Hi-Lo Card Game',
    description:
      'Call the next card higher, lower or the same. Priced off the card already face up, with the whole grid published.',
    url: '/games/hilo',
  },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}

import type { Metadata } from 'next';

// Metadata only. The screen itself is a client component and cannot export this, so the
// segment carries its own title, description and canonical here instead of inheriting
// the site-wide ones and giving every URL the same entry in a result page.
export const metadata: Metadata = {
  title: 'Desert Gold Slot',
  description:
    'A five-reel, ten-line slot. The reels are drawn from your seeds and the full paytable is published.',
  alternates: { canonical: '/games/desert-gold' },
  openGraph: {
    title: 'Desert Gold Slot',
    description:
      'A five-reel, ten-line slot. The reels are drawn from your seeds and the full paytable is published.',
    url: '/games/desert-gold',
  },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}

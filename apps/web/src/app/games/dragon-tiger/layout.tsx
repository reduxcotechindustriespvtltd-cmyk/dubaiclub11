import type { Metadata } from 'next';

// Metadata only. The screen itself is a client component and cannot export this, so the
// segment carries its own title, description and canonical here instead of inheriting
// the site-wide ones and giving every URL the same entry in a result page.
export const metadata: Metadata = {
  title: 'Dragon Tiger Online',
  description:
    'One card each to Dragon and Tiger, highest wins, with a tie paying more. Dealt from your own seeds before the hand is shown.',
  alternates: { canonical: '/games/dragon-tiger' },
  openGraph: {
    title: 'Dragon Tiger Online',
    description:
      'One card each to Dragon and Tiger, highest wins, with a tie paying more. Dealt from your own seeds before the hand is shown.',
    url: '/games/dragon-tiger',
  },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}

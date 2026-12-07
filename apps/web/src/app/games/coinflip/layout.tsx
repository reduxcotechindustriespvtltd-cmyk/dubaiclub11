import type { Metadata } from 'next';

// Metadata only. The screen itself is a client component and cannot export this, so the
// segment carries its own title, description and canonical here instead of inheriting
// the site-wide ones and giving every URL the same entry in a result page.
export const metadata: Metadata = {
  title: 'Coin Flip Game',
  description: 'Call heads or tails and build a streak. Each flip is drawn from your own seeds.',
  alternates: { canonical: '/games/coinflip' },
  openGraph: {
    title: 'Coin Flip Game',
    description: 'Call heads or tails and build a streak. Each flip is drawn from your own seeds.',
    url: '/games/coinflip',
  },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}

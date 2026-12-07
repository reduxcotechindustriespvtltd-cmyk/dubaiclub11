import type { Metadata } from 'next';

// Metadata only. The screen itself is a client component and cannot export this, so the
// segment carries its own title, description and canonical here instead of inheriting
// the site-wide ones and giving every URL the same entry in a result page.
export const metadata: Metadata = {
  title: 'Palm Roulette Online',
  description:
    'Single-zero roulette with straight, outside, dozen and column bets. The pocket is drawn from your own seeds.',
  alternates: { canonical: '/games/roulette' },
  openGraph: {
    title: 'Palm Roulette Online',
    description:
      'Single-zero roulette with straight, outside, dozen and column bets. The pocket is drawn from your own seeds.',
    url: '/games/roulette',
  },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}

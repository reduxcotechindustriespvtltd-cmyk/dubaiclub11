import type { Metadata } from 'next';

// Metadata only. The screen itself is a client component and cannot export this, so the
// segment carries its own title, description and canonical here instead of inheriting
// the site-wide ones and giving every URL the same entry in a result page.
export const metadata: Metadata = {
  title: 'Plinko Game Online',
  description:
    'Drop a ball through the pegs into a multiplier bucket. Rows and risk are yours to choose, and every drop is provably fair.',
  alternates: { canonical: '/games/plinko' },
  openGraph: {
    title: 'Plinko Game Online',
    description:
      'Drop a ball through the pegs into a multiplier bucket. Rows and risk are yours to choose, and every drop is provably fair.',
    url: '/games/plinko',
  },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}

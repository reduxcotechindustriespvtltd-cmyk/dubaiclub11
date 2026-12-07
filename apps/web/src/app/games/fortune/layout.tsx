import type { Metadata } from 'next';

// Metadata only. The screen itself is a client component and cannot export this, so the
// segment carries its own title, description and canonical here instead of inheriting
// the site-wide ones and giving every URL the same entry in a result page.
export const metadata: Metadata = {
  title: 'Fortune Wheel Game',
  description:
    'Spin a wheel of published multipliers. Segment counts and risk levels are yours to pick, and the table for each is public.',
  alternates: { canonical: '/games/fortune' },
  openGraph: {
    title: 'Fortune Wheel Game',
    description:
      'Spin a wheel of published multipliers. Segment counts and risk levels are yours to pick, and the table for each is public.',
    url: '/games/fortune',
  },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}

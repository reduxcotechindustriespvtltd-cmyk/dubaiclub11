import type { Metadata } from 'next';

// Metadata only. The screen itself is a client component and cannot export this, so the
// segment carries its own title, description and canonical here instead of inheriting
// the site-wide ones and giving every URL the same entry in a result page.
export const metadata: Metadata = {
  title: 'Fruit Blast Slot',
  description:
    'A three-reel, five-line fruit machine. Every win runs the whole line, so something pays often.',
  alternates: { canonical: '/games/fruit-blast' },
  openGraph: {
    title: 'Fruit Blast Slot',
    description:
      'A three-reel, five-line fruit machine. Every win runs the whole line, so something pays often.',
    url: '/games/fruit-blast',
  },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}

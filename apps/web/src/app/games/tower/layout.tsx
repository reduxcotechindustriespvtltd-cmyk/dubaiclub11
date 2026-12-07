import type { Metadata } from 'next';

// Metadata only. The screen itself is a client component and cannot export this, so the
// segment carries its own title, description and canonical here instead of inheriting
// the site-wide ones and giving every URL the same entry in a result page.
export const metadata: Metadata = {
  title: 'Dragon Tower Game',
  description:
    'Climb the tower one safe tile at a time, cashing out before a wrong step. The whole layout is drawn from your seeds up front.',
  alternates: { canonical: '/games/tower' },
  openGraph: {
    title: 'Dragon Tower Game',
    description:
      'Climb the tower one safe tile at a time, cashing out before a wrong step. The whole layout is drawn from your seeds up front.',
    url: '/games/tower',
  },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}

import type { Metadata } from 'next';

// Metadata only. The screen itself is a client component and cannot export this, so the
// segment carries its own title, description and canonical here instead of inheriting
// the site-wide ones and giving every URL the same entry in a result page.
export const metadata: Metadata = {
  title: 'Lucky 7 Up Down',
  description:
    'Call the roll above seven, below seven, or exactly seven. Every result is provably fair.',
  alternates: { canonical: '/games/lucky7' },
  openGraph: {
    title: 'Lucky 7 Up Down',
    description:
      'Call the roll above seven, below seven, or exactly seven. Every result is provably fair.',
    url: '/games/lucky7',
  },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}

import type { Metadata } from 'next';

// Metadata only. The screen itself is a client component and cannot export this, so the
// segment carries its own title, description and canonical here instead of inheriting
// the site-wide ones and giving every URL the same entry in a result page.
export const metadata: Metadata = {
  title: 'Jhandi Munda Online',
  description:
    'Six dice, six symbols — pick one and count how many land on it. The classic Indian dice game, provably fair.',
  alternates: { canonical: '/games/jhandi-munda' },
  openGraph: {
    title: 'Jhandi Munda Online',
    description:
      'Six dice, six symbols — pick one and count how many land on it. The classic Indian dice game, provably fair.',
    url: '/games/jhandi-munda',
  },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}

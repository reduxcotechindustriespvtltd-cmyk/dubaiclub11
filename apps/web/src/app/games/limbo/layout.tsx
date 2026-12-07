import type { Metadata } from 'next';

// Metadata only. The screen itself is a client component and cannot export this, so the
// segment carries its own title, description and canonical here instead of inheriting
// the site-wide ones and giving every URL the same entry in a result page.
export const metadata: Metadata = {
  title: 'Limbo Game',
  description:
    'Pick a target multiplier and see whether the round clears it. Provably fair, with the result recomputable from your seeds.',
  alternates: { canonical: '/games/limbo' },
  openGraph: {
    title: 'Limbo Game',
    description:
      'Pick a target multiplier and see whether the round clears it. Provably fair, with the result recomputable from your seeds.',
    url: '/games/limbo',
  },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}

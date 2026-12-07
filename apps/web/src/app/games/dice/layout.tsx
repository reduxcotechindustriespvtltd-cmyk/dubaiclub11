import type { Metadata } from 'next';

// Metadata only. The screen itself is a client component and cannot export this, so the
// segment carries its own title, description and canonical here instead of inheriting
// the site-wide ones and giving every URL the same entry in a result page.
export const metadata: Metadata = {
  title: 'Dice Game',
  description:
    'Roll over or under your own target. The result comes from your client seed, our hashed server seed and a nonce, so every roll can be recomputed.',
  alternates: { canonical: '/games/dice' },
  openGraph: {
    title: 'Dice Game',
    description:
      'Roll over or under your own target. The result comes from your client seed, our hashed server seed and a nonce, so every roll can be recomputed.',
    url: '/games/dice',
  },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}

import type { Metadata } from 'next';

// Metadata only. The screen itself is a client component and cannot export this, so the
// segment carries its own title, description and canonical here instead of inheriting
// the site-wide ones and giving every URL the same entry in a result page.
export const metadata: Metadata = {
  title: 'Andar Bahar Online',
  description:
    'The classic Indian card game: pick Andar or Bahar and wait for the matching card. Dealt from a deck your own seeds shuffled.',
  alternates: { canonical: '/games/andar-bahar' },
  openGraph: {
    title: 'Andar Bahar Online',
    description:
      'The classic Indian card game: pick Andar or Bahar and wait for the matching card. Dealt from a deck your own seeds shuffled.',
    url: '/games/andar-bahar',
  },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}

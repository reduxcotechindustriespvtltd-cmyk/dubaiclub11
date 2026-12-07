import type { Metadata } from 'next';

// Metadata only. The screen itself is a client component and cannot export this, so the
// segment carries its own title, description and canonical here instead of inheriting
// the site-wide ones and giving every URL the same entry in a result page.
export const metadata: Metadata = {
  title: 'Mines Game',
  description:
    'Open tiles and avoid the mines, cashing out whenever you choose. The board is laid out from your own seeds before the first tile is opened.',
  alternates: { canonical: '/games/mines' },
  openGraph: {
    title: 'Mines Game',
    description:
      'Open tiles and avoid the mines, cashing out whenever you choose. The board is laid out from your own seeds before the first tile is opened.',
    url: '/games/mines',
  },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}

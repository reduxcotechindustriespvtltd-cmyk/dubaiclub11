import type { Metadata } from 'next';

// Metadata only. The screen itself is a client component and cannot export this, so the
// segment carries its own title, description and canonical here instead of inheriting
// the site-wide ones and giving every URL the same entry in a result page.
export const metadata: Metadata = {
  title: 'Keno Game Online',
  description:
    'Pick your numbers and see how many the draw matches. The full paytable is published for every risk level.',
  alternates: { canonical: '/games/keno' },
  openGraph: {
    title: 'Keno Game Online',
    description:
      'Pick your numbers and see how many the draw matches. The full paytable is published for every risk level.',
    url: '/games/keno',
  },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}

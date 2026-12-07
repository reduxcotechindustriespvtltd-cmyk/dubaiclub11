import type { Metadata } from 'next';

// Metadata only. The screen itself is a client component and cannot export this, so the
// segment carries its own title, description and canonical here instead of inheriting
// the site-wide ones and giving every URL the same entry in a result page.
export const metadata: Metadata = {
  title: 'Invite Wheel',
  description:
    'A free spin every day, plus one for every friend who joins. Each spin is decided by the same published algorithm as every game here.',
  alternates: { canonical: '/wheel' },
  openGraph: {
    title: 'Invite Wheel',
    description:
      'A free spin every day, plus one for every friend who joins. Each spin is decided by the same published algorithm as every game here.',
    url: '/wheel',
  },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}

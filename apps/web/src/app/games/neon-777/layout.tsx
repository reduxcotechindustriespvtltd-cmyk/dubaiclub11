import type { Metadata } from 'next';

// Metadata only. The screen itself is a client component and cannot export this, so the
// segment carries its own title, description and canonical here instead of inheriting
// the site-wide ones and giving every URL the same entry in a result page.
export const metadata: Metadata = {
  title: 'Neon 777 Slot',
  description:
    'Five reels, four rows and ten lines, built for rare and large wins. The paytable is published for every symbol.',
  alternates: { canonical: '/games/neon-777' },
  openGraph: {
    title: 'Neon 777 Slot',
    description:
      'Five reels, four rows and ten lines, built for rare and large wins. The paytable is published for every symbol.',
    url: '/games/neon-777',
  },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}

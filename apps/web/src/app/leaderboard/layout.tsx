import type { Metadata } from 'next';

// Metadata only. The screen itself is a client component and cannot export this, so the
// segment carries its own title, description and canonical here instead of inheriting
// the site-wide ones and giving every URL the same entry in a result page.
export const metadata: Metadata = {
  title: 'Leaderboard',
  description:
    'Who is ahead today. Every figure on the board is measured from the ledger, not from anything a screen remembers.',
  alternates: { canonical: '/leaderboard' },
  openGraph: {
    title: 'Leaderboard',
    description:
      'Who is ahead today. Every figure on the board is measured from the ledger, not from anything a screen remembers.',
    url: '/leaderboard',
  },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}

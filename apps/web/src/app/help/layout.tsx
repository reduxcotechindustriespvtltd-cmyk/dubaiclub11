import type { Metadata } from 'next';

// Metadata only. The screen itself is a client component and cannot export this, so the
// segment carries its own title, description and canonical here instead of inheriting
// the site-wide ones and giving every URL the same entry in a result page.
export const metadata: Metadata = {
  title: 'Help and FAQ',
  description: 'Answers about deposits, withdrawals, provable fairness and how each game works.',
  alternates: { canonical: '/help' },
  openGraph: {
    title: 'Help and FAQ',
    description: 'Answers about deposits, withdrawals, provable fairness and how each game works.',
    url: '/help',
  },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}

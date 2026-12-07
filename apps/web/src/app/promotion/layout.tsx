import type { Metadata } from 'next';

// Metadata only. The screen itself is a client component and cannot export this, so the
// segment carries its own title, description and canonical here instead of inheriting
// the site-wide ones and giving every URL the same entry in a result page.
export const metadata: Metadata = {
  title: 'Invite Friends',
  description: 'Share your code and earn a wheel spin for every friend who joins.',
  alternates: { canonical: '/promotion' },
  openGraph: {
    title: 'Invite Friends',
    description: 'Share your code and earn a wheel spin for every friend who joins.',
    url: '/promotion',
  },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}

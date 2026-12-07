import type { Metadata } from 'next';

// Metadata only. The screen itself is a client component and cannot export this, so the
// segment carries its own title, description and canonical here instead of inheriting
// the site-wide ones and giving every URL the same entry in a result page.
export const metadata: Metadata = {
  title: 'Verify a Round',
  description:
    'Recompute any result yourself from the published seeds. Every game here can be checked independently.',
  alternates: { canonical: '/verify' },
  openGraph: {
    title: 'Verify a Round',
    description:
      'Recompute any result yourself from the published seeds. Every game here can be checked independently.',
    url: '/verify',
  },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}

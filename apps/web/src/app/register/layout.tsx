import type { Metadata } from 'next';

// Metadata only. The screen itself is a client component and cannot export this, so the
// segment carries its own title, description and canonical here instead of inheriting
// the site-wide ones and giving every URL the same entry in a result page.
export const metadata: Metadata = {
  title: 'Create an Account',
  description: 'Open an account to play. You must be 18 or older.',
  alternates: { canonical: '/register' },
  openGraph: {
    title: 'Create an Account',
    description: 'Open an account to play. You must be 18 or older.',
    url: '/register',
  },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}

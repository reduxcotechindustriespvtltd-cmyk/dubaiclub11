import type { Metadata } from 'next';

// Metadata only. The screen itself is a client component and cannot export this, so the
// segment carries its own title, description and canonical here instead of inheriting
// the site-wide ones and giving every URL the same entry in a result page.
export const metadata: Metadata = {
  title: 'Log In',
  description: 'Sign in to your Dubai Club 11 account.',
  alternates: { canonical: '/login' },
  openGraph: {
    title: 'Log In',
    description: 'Sign in to your Dubai Club 11 account.',
    url: '/login',
  },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}

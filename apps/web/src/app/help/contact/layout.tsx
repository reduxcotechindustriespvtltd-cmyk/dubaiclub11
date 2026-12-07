import type { Metadata } from 'next';

// Metadata only. The screen itself is a client component and cannot export this, so the
// segment carries its own title, description and canonical here instead of inheriting
// the site-wide ones and giving every URL the same entry in a result page.
export const metadata: Metadata = {
  title: 'Contact Support',
  description: 'Send a message to support and get a reply by email.',
  alternates: { canonical: '/help/contact' },
  openGraph: {
    title: 'Contact Support',
    description: 'Send a message to support and get a reply by email.',
    url: '/help/contact',
  },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}

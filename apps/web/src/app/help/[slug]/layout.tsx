import type { Metadata } from 'next';

/**
 * The help pages are stored content, so their titles live here rather than being
 * fetched: metadata is produced on the server before the page renders, and a request
 * to the API at that moment would hold up the whole document for a heading.
 *
 * A slug that is not listed still gets a title — a generic one — rather than inheriting
 * the site default and putting a second copy of the home page in the index.
 */
const PAGES: Record<string, { title: string; description: string }> = {
  fairness: {
    title: 'Provably Fair Games',
    description:
      'How every result is decided: a hashed server seed published before play, your own client seed, and a nonce. Any round can be recomputed on the verification page.',
  },
  terms: {
    title: 'Terms of Use',
    description: 'The terms you agree to by using Dubai Club 11. You must be 18 or older to play.',
  },
  privacy: {
    title: 'Privacy Policy',
    description: 'What we store about you, why we store it, and what we do not do with it.',
  },
};

export function generateMetadata({ params }: { params: { slug: string } }): Metadata {
  const page = PAGES[params.slug];
  const title = page?.title ?? 'Help';
  const description = page?.description ?? 'Help and answers for Dubai Club 11.';
  const url = `/help/${params.slug}`;
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url },
  };
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}

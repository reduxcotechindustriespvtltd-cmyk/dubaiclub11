import type { Metadata } from 'next';

/**
 * One description per round length, so the four colour routes are four results in a
 * search page rather than four copies of one.
 */
const MODES: Record<string, { title: string; description: string }> = {
  '30s': {
    title: '30 Second Colour Prediction',
    description:
      'Colour prediction on a 30-second round. The hash of the result is published before betting opens and the seed afterwards, so every round can be rechecked.',
  },
  '1m': {
    title: '1 Minute Colour Prediction',
    description:
      'Colour prediction on a one-minute round. Each round publishes its hash before betting opens and its seed once it closes, so the result can be recomputed.',
  },
  '3m': {
    title: '3 Minute Colour Prediction',
    description:
      'Colour prediction on a three-minute round, with the same published hash and revealed seed as every other round here.',
  },
  '5m': {
    title: '5 Minute Colour Prediction',
    description:
      'Colour prediction on a five-minute round. Longer rounds, the same provably fair commit and reveal.',
  },
};

const FALLBACK = {
  title: 'Colour Prediction',
  description:
    'Colour prediction with a published hash before betting opens and a revealed seed afterwards.',
};

export function generateMetadata({ params }: { params: { mode: string } }): Metadata {
  const page = MODES[params.mode] ?? FALLBACK;
  const url = `/games/colour/${params.mode}`;
  return {
    title: page.title,
    description: page.description,
    alternates: { canonical: url },
    openGraph: { title: page.title, description: page.description, url },
  };
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}

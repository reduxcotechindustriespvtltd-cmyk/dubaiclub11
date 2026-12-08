import { DifficultyTable } from '@/components/difficulty-table';
import { notFound } from 'next/navigation';
import { API_URL } from '@/lib/config';

interface PageContent {
  slug: string;
  title: string;
  body: string;
}

async function loadPage(slug: string): Promise<PageContent | null> {
  try {
    const response = await fetch(`${API_URL}/content/pages/${slug}`, {
      next: { revalidate: 300 },
    });
    if (!response.ok) return null;
    return (await response.json()) as PageContent;
  } catch {
    return null;
  }
}

export default async function ContentPage({ params }: { params: { slug: string } }) {
  const page = await loadPage(params.slug);
  if (!page) notFound();

  return (
    <article className="space-y-4 px-4 py-4">
      <h1 className="text-xl font-bold">{page.title}</h1>
      {page.body.split('\n\n').map((paragraph, index) => (
        <p key={index} className="whitespace-pre-line text-sm leading-relaxed text-ink-muted">
          {paragraph}
        </p>
      ))}

      {/* On the fairness page only: difficulty is part of how a result is priced, so it
          belongs beside the explanation of how a result is decided. */}
      {params.slug === 'fairness' ? <DifficultyTable /> : null}
    </article>
  );
}

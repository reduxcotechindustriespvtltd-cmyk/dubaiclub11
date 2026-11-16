'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';

interface FaqItem {
  id: string;
  question: string;
  answer: string;
  category: string;
}

export default function HelpPage() {
  const [faq, setFaq] = useState<FaqItem[]>([]);
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    void api<FaqItem[]>('/content/faq')
      .then(setFaq)
      .catch(() => setFaq([]));
  }, []);

  return (
    <div className="space-y-5 px-4 py-4">
      <h1 className="text-xl font-bold">Help</h1>

      <nav className="grid grid-cols-2 gap-3">
        <Link href="/help/fairness" className="rounded-xl bg-surface-raised p-4 text-sm font-semibold">
          Provably fair
        </Link>
        <Link href="/verify" className="rounded-xl bg-surface-raised p-4 text-sm font-semibold">
          Verify a round
        </Link>
        <Link href="/help/terms" className="rounded-xl bg-surface-raised p-4 text-sm font-semibold">
          Terms
        </Link>
        <Link href="/help/privacy" className="rounded-xl bg-surface-raised p-4 text-sm font-semibold">
          Privacy
        </Link>
      </nav>

      {faq.length > 0 ? (
        <section>
          <h2 className="mb-2 text-sm font-semibold text-ink-muted">Frequently asked</h2>
          <ul className="divide-y divide-line rounded-xl bg-surface-raised">
            {faq.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => setOpen(open === item.id ? null : item.id)}
                  className="w-full px-3 py-3 text-left text-sm font-medium"
                >
                  {item.question}
                </button>
                {open === item.id ? (
                  <p className="px-3 pb-3 text-sm text-ink-muted">{item.answer}</p>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <Link
        href="/help/contact"
        className="block rounded-xl bg-game-violet px-4 py-3 text-center text-sm font-semibold text-white"
      >
        Contact support
      </Link>
    </div>
  );
}

'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import { Field } from '@/components/field';
import { GradientHeader } from '@/components/gradient-header';

export default function ContactPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    try {
      await api('/content/support', {
        method: 'POST',
        body: JSON.stringify({ email: email || undefined, subject, body }),
      });
      setSent(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not send that');
    }
  }

  // Home, not router.back(): this screen is reached from the account page, the help
  // index and the footer, and the one place "back" always means from any of them is
  // the lobby.
  const header = <GradientHeader title="Contact support" onBack={() => router.push('/')} />;

  if (sent) {
    return (
      <div className="min-h-dvh">
        {header}
        <div className="px-4 py-10 text-center">
          <p className="text-lg font-semibold">Thanks — we have your message.</p>
          <p className="mt-2 text-sm text-ink-muted">
            Support will reply by email if you left an address.
          </p>
          <button
            type="button"
            onClick={() => router.push('/')}
            className="btn-primary mt-6 px-6 py-3"
          >
            Back to home
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-dvh">
      {header}
      <form onSubmit={submit} className="space-y-4 px-4 py-4">
        <Field label="Email (optional)" value={email} onChange={setEmail} autoComplete="email" />
        <Field label="Subject" value={subject} onChange={setSubject} />
        <label className="block text-sm">
          <span className="text-ink-muted">Message</span>
          <textarea
            value={body}
            onChange={(event) => setBody(event.target.value)}
            rows={6}
            className="mt-1 w-full rounded-lg border border-line bg-surface-sunken px-3 py-2.5"
          />
        </label>
        {error ? <p className="text-sm text-game-red">{error}</p> : null}
        <button type="submit" className="btn-primary w-full py-3 font-semibold text-white">
          Send
        </button>
      </form>
    </div>
  );
}

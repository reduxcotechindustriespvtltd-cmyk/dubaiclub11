'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { Field } from '@/components/field';

function LoginForm() {
  const router = useRouter();
  // Set when a guard sent them here; only ever an in-site path.
  const next = useSearchParams().get('next');
  const { signIn } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await signIn(username, password);
      router.push(next?.startsWith('/') ? next : '/');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not sign in');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4 px-4 py-6">
      <h1 className="text-xl font-bold">Sign in</h1>

      <Field label="Username" value={username} onChange={setUsername} autoComplete="username" />
      <Field
        label="Password"
        value={password}
        onChange={setPassword}
        type="password"
        autoComplete="current-password"
      />

      {error ? <p className="text-sm text-game-red">{error}</p> : null}

      <button
        type="submit"
        disabled={busy}
        className="w-full btn-primary py-3 font-semibold text-white disabled:opacity-50"
      >
        {busy ? 'Signing in…' : 'Sign in'}
      </button>

      <p className="text-center text-sm text-ink-muted">
        New here?{' '}
        <Link
          href={next ? `/register?next=${encodeURIComponent(next)}` : '/register'}
          className="underline underline-offset-2"
        >
          Create an account
        </Link>
      </p>
    </form>
  );
}

export default function LoginPage() {
  // `next` comes from the URL, which a prerender cannot know; the form waits behind a
  // boundary so the rest of the page can still be built ahead of time.
  return (
    <Suspense fallback={<div className="px-4 py-6"><div className="skeleton h-72 rounded-xl" /></div>}>
      <LoginForm />
    </Suspense>
  );
}

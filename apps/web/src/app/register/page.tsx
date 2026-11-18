'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { COIN_NOTICE } from '@gamezone/shared';
import { useAuth } from '@/lib/auth-context';
import { Field } from '@/components/field';

function RegisterForm() {
  const router = useRouter();
  const next = useSearchParams().get('next');
  const { signUp } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [email, setEmail] = useState('');
  const [referralCode, setReferralCode] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!confirmed) {
      setError('Please confirm you are 18 or older and accept the Terms');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await signUp({
        username,
        password,
        email: email || undefined,
        referralCode: referralCode || undefined,
      });
      router.push(next?.startsWith('/') ? next : '/');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not create that account');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4 px-4 py-6">
      <h1 className="text-xl font-bold">Create an account</h1>

      {/* Required notice, shown before the player can sign up. */}
      <p className="card p-3 text-sm text-ink-muted">{COIN_NOTICE}</p>

      <Field label="Username" value={username} onChange={setUsername} autoComplete="username" />
      <Field
        label="Password"
        value={password}
        onChange={setPassword}
        type="password"
        autoComplete="new-password"
      />
      <Field label="Email (optional)" value={email} onChange={setEmail} autoComplete="email" />
      <Field label="Referral code (optional)" value={referralCode} onChange={setReferralCode} />

      <label className="flex items-start gap-2 text-sm">
        <input
          type="checkbox"
          checked={confirmed}
          onChange={(event) => setConfirmed(event.target.checked)}
          className="mt-0.5"
        />
        <span className="text-ink-muted">
          I am 18 or older and I accept the{' '}
          <Link href="/help/terms" className="underline underline-offset-2">
            Terms
          </Link>
          .
        </span>
      </label>

      {error ? <p className="text-sm text-game-red">{error}</p> : null}

      <button
        type="submit"
        disabled={busy}
        className="w-full btn-primary py-3 font-semibold text-white disabled:opacity-50"
      >
        {busy ? 'Creating…' : 'Create account'}
      </button>

      <p className="text-center text-sm text-ink-muted">
        Already have an account?{' '}
        <Link
          href={next ? `/login?next=${encodeURIComponent(next)}` : '/login'}
          className="underline underline-offset-2"
        >
          Sign in
        </Link>
      </p>
    </form>
  );
}

export default function RegisterPage() {
  // `next` comes from the URL, which a prerender cannot know; the form waits behind a
  // boundary so the rest of the page can still be built ahead of time.
  return (
    <Suspense fallback={<div className="px-4 py-6"><div className="skeleton h-[28rem] rounded-xl" /></div>}>
      <RegisterForm />
    </Suspense>
  );
}

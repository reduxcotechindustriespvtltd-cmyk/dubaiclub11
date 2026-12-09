'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Lock, UserRound } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { AuthScreen } from '@/components/auth-screen';
import { Field } from '@/components/field';
import { FormError } from '@/components/form-error';

function LoginForm() {
  const router = useRouter();
  const { signIn } = useAuth();
  // Set when a guard sent them here; only ever an in-site path.
  const next = useSearchParams().get('next');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(true);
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
    <AuthScreen
      title="Log in"
      subtitle={
        <>
          Log in with your username and password
          <br />
          If you forget your password, please contact customer service
        </>
      }
    >
      <form onSubmit={submit}>
        <div className="mb-6 flex border-b border-line">
          <span className="tab tab-on">
            <UserRound className="h-6 w-6" />
            Username
          </span>
        </div>

        <div className="space-y-5">
          <Field
            label="Username"
            value={username}
            onChange={setUsername}
            autoComplete="username"
            placeholder="Please enter your username"
            icon={<UserRound className="h-5 w-5" />}
          />
          <Field
            label="Password"
            value={password}
            onChange={setPassword}
            type="password"
            autoComplete="current-password"
            placeholder="Password"
            icon={<Lock className="h-5 w-5" />}
          />
        </div>

        <div className="mt-4 flex items-center justify-between text-sm">
          <label className="flex items-center gap-2 text-ink-muted">
            <input
              type="checkbox"
              checked={remember}
              onChange={(event) => setRemember(event.target.checked)}
              className="h-4 w-4 accent-brand"
            />
            Stay signed in
          </label>
          <Link href="/help/contact" className="font-semibold text-brand">
            Forgot password?
          </Link>
        </div>

        <FormError>{error}</FormError>

        {/* Grey until there is something to send, as this design does. */}
        <button
          type="submit"
          disabled={busy || !username || !password}
          className="btn-primary mt-6 w-full py-4"
        >
          {busy ? 'Signing in…' : 'Log in'}
        </button>

        <Link
          href={next ? `/register?next=${encodeURIComponent(next)}` : '/register'}
          className="btn-secondary mt-3 w-full py-4"
        >
          Register
        </Link>
      </form>
    </AuthScreen>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="px-4 py-6">
          <div className="skeleton h-72 rounded-xl" />
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}

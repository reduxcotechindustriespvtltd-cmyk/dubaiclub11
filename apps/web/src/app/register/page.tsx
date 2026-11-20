'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Lock, Ticket, UserRound } from 'lucide-react';
import { COIN_NOTICE } from '@gamezone/shared';
import { useAuth } from '@/lib/auth-context';
import { AuthScreen } from '@/components/auth-screen';
import { Field } from '@/components/field';

function RegisterForm() {
  const router = useRouter();
  const { signUp } = useAuth();
  const next = useSearchParams().get('next');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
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
    if (password !== confirm) {
      setError('Those passwords do not match');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await signUp({
        username,
        password,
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
    <AuthScreen title="Register" subtitle="Create an account with a username and password">
      <form onSubmit={submit}>
        {/* The single tab this form has, kept so it matches the two-tab sign-in screen. */}
        <div className="mb-6 flex border-b border-line">
          <span className="tab tab-on">
            <UserRound className="h-6 w-6" />
            Register your account
          </span>
        </div>

        <div className="space-y-5">
          <Field
            label="Username"
            value={username}
            onChange={setUsername}
            autoComplete="username"
            placeholder="Choose a username"
            icon={<UserRound className="h-5 w-5" />}
            maxLength={20}
          />
          <Field
            label="Password"
            value={password}
            onChange={setPassword}
            type="password"
            autoComplete="new-password"
            placeholder="Set password"
            icon={<Lock className="h-5 w-5" />}
          />
          <Field
            label="Confirm password"
            value={confirm}
            onChange={setConfirm}
            type="password"
            autoComplete="new-password"
            placeholder="Confirm password"
            icon={<Lock className="h-5 w-5" />}
          />
          <Field
            label="Invite code"
            value={referralCode}
            onChange={setReferralCode}
            placeholder="Optional"
            icon={<Ticket className="h-5 w-5" />}
            maxLength={32}
          />
        </div>

        {/* Required notice, shown before the player can sign up. */}
        <p className="mt-5 rounded-lg bg-brand-soft px-3.5 py-3 text-[13px] leading-snug text-ink-muted">
          {COIN_NOTICE}
        </p>

        <label className="mt-4 flex items-start gap-2.5 text-sm">
          <input
            type="checkbox"
            checked={confirmed}
            onChange={(event) => setConfirmed(event.target.checked)}
            className="mt-0.5 h-5 w-5 shrink-0 accent-brand"
          />
          <span className="text-ink-muted">
            I am 18 or older and I have read and agree to the{' '}
            <Link href="/help/terms" className="font-semibold text-brand">
              【Privacy Agreement】
            </Link>
          </span>
        </label>

        {error ? <p className="mt-4 text-sm font-semibold text-brand">{error}</p> : null}

        <button type="submit" disabled={busy} className="btn-primary mt-6 w-full py-4">
          {busy ? 'Creating…' : 'Create account'}
        </button>

        <Link
          href={next ? `/login?next=${encodeURIComponent(next)}` : '/login'}
          className="btn-secondary mt-3 w-full py-4"
        >
          I have an account <span className="font-extrabold">Login</span>
        </Link>
      </form>
    </AuthScreen>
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

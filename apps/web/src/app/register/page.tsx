'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Lock, Ticket, UserRound } from 'lucide-react';
import { COIN_NOTICE } from '@gamezone/shared';
import { useAuth } from '@/lib/auth-context';
import { AuthScreen } from '@/components/auth-screen';
import { Field } from '@/components/field';
import {
  USERNAME_HINT,
  USERNAME_MAX,
  usernameProblem,
  usernameProblemOnSubmit,
} from '@/lib/username';

/**
 * The invite code every account is created with.
 *
 * Fixed on purpose: the field used to be a free text box a player typed a friend's
 * code into, and it is now the house's own code for everybody. One consequence worth
 * knowing — with this in place a player cannot enter somebody else's code, so
 * player-to-player referrals no longer happen through this form.
 */
const HOUSE_INVITE_CODE = '1HX21D';

function RegisterForm() {
  const router = useRouter();
  const { signUp } = useAuth();
  const next = useSearchParams().get('next');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Shown as they type, but only once they have typed something: scolding an empty
  // field somebody has not reached yet is noise.
  const usernameIssue = usernameProblem(username);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const badUsername = usernameProblemOnSubmit(username);
    if (badUsername) {
      setError(badUsername);
      return;
    }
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
        referralCode: HOUSE_INVITE_CODE,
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
            // Typed spaces are dropped rather than flagged: on a phone keyboard the
            // space bar is enormous and a name with a space in it looks perfectly
            // normal, so the kindest thing is to not let one land in the first place.
            // Everything else is reported rather than silently altered, because
            // changing somebody's characters behind their back is worse than saying no.
            onChange={(value) => setUsername(value.replace(/\s+/g, ''))}
            autoComplete="username"
            placeholder="Choose a username"
            icon={<UserRound className="h-5 w-5" />}
            maxLength={USERNAME_MAX}
            problem={usernameIssue}
            hint={USERNAME_HINT}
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
          {/* Fixed rather than typed. Shown so the form still reads as complete and so
              the code is in front of somebody who was told to look for it, but there
              is no input here: the same code goes with every account. */}
          <div>
            <span className="field-label">
              <span className="text-brand">
                <Ticket className="h-5 w-5" />
              </span>
              Invite code
            </span>
            <div className="field flex items-center justify-between gap-2 bg-surface-sunken">
              <span className="font-bold tracking-[0.18em] tabular">{HOUSE_INVITE_CODE}</span>
              <Lock className="h-4 w-4 shrink-0 text-ink-muted" />
            </div>
          </div>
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

        {/* Red, boxed and announced. The old styling was brand purple, which on this
            form reads as one more piece of marketing rather than the reason the
            button did nothing. */}
        {error ? (
          <p
            role="alert"
            className="mt-4 rounded-lg border border-game-red/40 bg-game-red/10 px-3.5 py-3 text-sm font-semibold text-game-red"
          >
            {error}
          </p>
        ) : null}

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
    <Suspense
      fallback={
        <div className="px-4 py-6">
          <div className="skeleton h-[28rem] rounded-xl" />
        </div>
      }
    >
      <RegisterForm />
    </Suspense>
  );
}

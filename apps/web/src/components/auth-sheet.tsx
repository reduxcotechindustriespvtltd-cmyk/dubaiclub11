'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { X } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { play } from '@/lib/feedback';
import { Field } from './field';

interface AuthSheetValue {
  /** Asks for a sign-in. `next` is where to go once it succeeds. */
  openLogin: (next?: string) => void;
  close: () => void;
}

const AuthSheetContext = createContext<AuthSheetValue | null>(null);

export function useAuthSheet(): AuthSheetValue {
  const value = useContext(AuthSheetContext);
  if (!value) throw new Error('useAuthSheet must be used inside AuthSheetProvider');
  return value;
}

/**
 * The sign-in sheet.
 *
 * A signed-out player who taps a game is asked to sign in here rather than being thrown
 * onto a separate page: the lobby stays behind the sheet, blurred, so it is obvious what
 * they were in the middle of and what they get back when they are done.
 */
export function AuthSheetProvider({ children }: { children: ReactNode }) {
  const [next, setNext] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  // Separate from `open` so the panel can animate out before it is unmounted.
  const [mounted, setMounted] = useState(false);

  const close = useCallback(() => {
    setOpen(false);
    setTimeout(() => setMounted(false), 220);
  }, []);

  const openLogin = useCallback((destination?: string) => {
    setNext(destination ?? null);
    setMounted(true);
    play('tap');
    // One frame mounted at rest, so the slide actually runs.
    requestAnimationFrame(() => requestAnimationFrame(() => setOpen(true)));
  }, []);

  const value = useMemo(() => ({ openLogin, close }), [openLogin, close]);

  return (
    <AuthSheetContext.Provider value={value}>
      {children}
      {mounted ? <Sheet open={open} next={next} onClose={close} /> : null}
    </AuthSheetContext.Provider>
  );
}

function Sheet({
  open,
  next,
  onClose,
}: {
  open: boolean;
  next: string | null;
  onClose: () => void;
}) {
  const router = useRouter();
  const { signIn } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const panel = useRef<HTMLDivElement>(null);

  // The page behind must not scroll under the sheet, and Escape must close it.
  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    panel.current?.querySelector('input')?.focus();
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await signIn(username, password);
      play('win');
      onClose();
      if (next) router.push(next);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not sign in');
    } finally {
      setBusy(false);
    }
  }

  const registerHref = next ? `/register?next=${encodeURIComponent(next)}` : '/register';

  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal aria-label="Sign in to play">
      <button
        type="button"
        aria-label="Close"
        onClick={onClose}
        className={`absolute inset-0 bg-black/55 backdrop-blur-md transition-opacity duration-200 ${
          open ? 'opacity-100' : 'opacity-0'
        }`}
      />

      <div
        ref={panel}
        className={`safe-bottom absolute inset-x-0 bottom-0 mx-auto max-w-screen-sm rounded-t-2xl border-x border-t border-line bg-surface-raised px-5 pb-6 pt-3 shadow-[0_-8px_40px_rgba(0,0,0,0.5)] transition-transform duration-200 ease-out ${
          open ? 'translate-y-0' : 'translate-y-full'
        }`}
      >
        <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-line" aria-hidden />
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute right-4 top-4 grid h-8 w-8 place-items-center rounded-full border border-line text-ink-muted"
        >
          <X className="h-4 w-4" />
        </button>

        <h2 className="text-xl font-extrabold tracking-tight">Sign in to play</h2>
        <p className="mt-1 text-sm text-ink-muted">
          Your coins, missions and play history live in your account.
        </p>

        <form onSubmit={submit} className="mt-4 space-y-3">
          <Field label="Username" value={username} onChange={setUsername} autoComplete="username" />
          <Field
            label="Password"
            value={password}
            onChange={setPassword}
            type="password"
            autoComplete="current-password"
          />

          {error ? <p className="text-sm font-semibold text-game-red">{error}</p> : null}

          <button type="submit" disabled={busy} className="btn-primary w-full py-3.5">
            {busy ? 'Signing in…' : 'Sign in'}
          </button>
        </form>

        <Link href={registerHref} onClick={onClose} className="btn-secondary mt-2 w-full py-3">
          Create an account — 1,000 free coins
        </Link>
      </div>
    </div>
  );
}

'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { useRouter } from 'next/navigation';
import { play } from '@/lib/feedback';
import { GiftArt } from './gift-art';

/** A game is something you play; anything else is somewhere you open. */
export type AuthSheetKind = 'game' | 'area';

interface AuthSheetValue {
  /** Asks for a sign-in. `next` is where to go once it succeeds. */
  openLogin: (next?: string, label?: string, kind?: AuthSheetKind) => void;
  close: () => void;
}

const AuthSheetContext = createContext<AuthSheetValue | null>(null);

export function useAuthSheet(): AuthSheetValue {
  const value = useContext(AuthSheetContext);
  if (!value) throw new Error('useAuthSheet must be used inside AuthSheetProvider');
  return value;
}

/**
 * The sign-in prompt.
 *
 * A signed-out player who taps a game is asked here rather than being thrown onto
 * another page: the lobby stays behind the sheet so it is obvious what they were in the
 * middle of, and declining leaves them exactly where they were.
 */
export function AuthSheetProvider({ children }: { children: ReactNode }) {
  const [next, setNext] = useState<string | null>(null);
  const [label, setLabel] = useState<string | null>(null);
  const [kind, setKind] = useState<AuthSheetKind>('game');
  const [open, setOpen] = useState(false);
  // Separate from `open` so the panel can animate out before it is unmounted.
  const [mounted, setMounted] = useState(false);

  const close = useCallback(() => {
    setOpen(false);
    setTimeout(() => setMounted(false), 220);
  }, []);

  const openLogin = useCallback(
    (destination?: string, name?: string, sort: AuthSheetKind = 'game') => {
    setNext(destination ?? null);
    setLabel(name ?? null);
    setKind(sort);
    setMounted(true);
    play('tap');
    // One frame mounted at rest, so the slide actually runs.
    requestAnimationFrame(() => requestAnimationFrame(() => setOpen(true)));
    },
    [],
  );

  const value = useMemo(() => ({ openLogin, close }), [openLogin, close]);

  return (
    <AuthSheetContext.Provider value={value}>
      {children}
      {mounted ? (
        <Sheet open={open} next={next} label={label} kind={kind} onClose={close} />
      ) : null}
    </AuthSheetContext.Provider>
  );
}

function Sheet({
  open,
  next,
  label,
  kind,
  onClose,
}: {
  open: boolean;
  next: string | null;
  label: string | null;
  kind: AuthSheetKind;
  onClose: () => void;
}) {
  const router = useRouter();

  // The page behind must not scroll under the sheet, and Escape must close it.
  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  function signIn() {
    onClose();
    router.push(next ? `/login?next=${encodeURIComponent(next)}` : '/login');
  }

  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal aria-label="Sign in to play">
      <button
        type="button"
        aria-label="Close"
        onClick={onClose}
        className={`absolute inset-0 bg-black/45 backdrop-blur-sm transition-opacity duration-200 ${
          open ? 'opacity-100' : 'opacity-0'
        }`}
      />

      <div
        className={`absolute inset-x-0 bottom-0 mx-auto max-w-screen-sm rounded-t-3xl bg-surface-raised px-6 pb-[calc(2.25rem+env(safe-area-inset-bottom,0px))] shadow-[0_-8px_40px_rgba(0,0,0,0.35)] transition-transform duration-200 ease-out ${
          open ? 'translate-y-0' : 'translate-y-full'
        }`}
      >
        {/* The gift breaks out above the sheet, as the artwork is meant to. */}
        <div className="-mt-16 flex justify-center">
          <GiftArt className="h-36 w-36 drop-shadow-[0_8px_18px_rgba(124,58,237,0.35)]" />
        </div>

        <h2 className="flex items-center justify-center gap-3 text-[26px] font-extrabold tracking-tight">
          <Flourish />
          Free Rupees
          <Flourish flipped />
        </h2>

        <p className="mx-auto mt-4 max-w-[19rem] text-center text-[15px] leading-relaxed">
          {kind === 'game' ? 'Log in to play ' : 'Log in to open '}
          {label ?? (kind === 'game' ? 'this game' : 'this page')} and keep your{' '}
          <span className="font-bold text-brand">Rupees, missions and history</span> on your
          account.
        </p>

        <button type="button" onClick={signIn} className="btn-primary mt-6 w-full py-4">
          {kind === 'game' ? 'Log in now to play' : 'Log in now'}
        </button>

        <button
          type="button"
          onClick={onClose}
          className="mt-2 w-full rounded-full py-3.5 text-center text-[15px] font-bold text-ink"
        >
          Don&apos;t log in yet, continue browsing
        </button>
      </div>
    </div>
  );
}

/** The small mark either side of the heading. */
function Flourish({ flipped = false }: { flipped?: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden
      className={`h-6 w-6 text-brand ${flipped ? '-scale-x-100' : ''}`}
    >
      <path
        d="M6 20c3-1 5-3.4 5-6.6C11 9.6 8.6 7 6 4c-1.6 3.4-2 6-2 8.4C4 16 4.8 18.4 6 20Z"
        fill="currentColor"
        opacity="0.55"
      />
      <path
        d="M14 20c3-1 5-3.4 5-6.6C19 9.6 16.6 7 14 4c-1.6 3.4-2 6-2 8.4 0 3.6.8 6 2 7.6Z"
        fill="currentColor"
      />
    </svg>
  );
}

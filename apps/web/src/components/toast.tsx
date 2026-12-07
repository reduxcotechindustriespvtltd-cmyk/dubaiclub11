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
import { CircleAlert, CircleCheck, Info, X } from 'lucide-react';

export type ToastTone = 'info' | 'warn' | 'success';

interface ToastValue {
  /** Shows a banner at the top of the screen. Replaces whatever is already up. */
  toast: (message: string, tone?: ToastTone) => void;
}

const ToastContext = createContext<ToastValue | null>(null);

export function useToast(): ToastValue {
  const value = useContext(ToastContext);
  if (!value) throw new Error('useToast must be used inside ToastProvider');
  return value;
}

/** How long a banner stays up before it withdraws on its own. */
const LINGER_MS = 4_200;

/**
 * The banner that tells a player why something did not happen.
 *
 * It comes down from the top rather than up from the bottom, because the screens that
 * raise one — the withdraw form above all — keep their action pinned to the bottom of
 * the viewport, and a message that covers the button a player just pressed is a message
 * about a button they can no longer see.
 *
 * One at a time: a second call replaces the first rather than stacking, so a repeated
 * tap says the same thing once rather than building a column of it.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [item, setItem] = useState<{ id: number; message: string; tone: ToastTone } | null>(null);
  const [shown, setShown] = useState(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  const clearTimers = useCallback(() => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  }, []);

  const hide = useCallback(() => {
    clearTimers();
    setShown(false);
    timers.current.push(setTimeout(() => setItem(null), 220));
  }, [clearTimers]);

  const toast = useCallback(
    (message: string, tone: ToastTone = 'info') => {
      clearTimers();
      setItem({ id: Date.now(), message, tone });
      // One frame at rest before it is told to come down, so the slide actually runs.
      requestAnimationFrame(() => requestAnimationFrame(() => setShown(true)));
      timers.current.push(setTimeout(hide, LINGER_MS));
    },
    [clearTimers, hide],
  );

  useEffect(() => clearTimers, [clearTimers]);

  const value = useMemo(() => ({ toast }), [toast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      {item ? (
        <div
          // Above every sheet and dialog: a banner explaining a refusal is worthless
          // underneath the thing that refused.
          className="pointer-events-none fixed inset-x-0 top-0 z-[60] flex justify-center px-4 pt-[calc(0.75rem+env(safe-area-inset-top,0px))]"
          role="status"
          aria-live="polite"
        >
          <div
            key={item.id}
            className={`pointer-events-auto flex w-full max-w-screen-sm items-start gap-2.5 rounded-xl px-4 py-3 text-[14px] font-semibold text-white shadow-[0_10px_30px_rgba(16,24,40,0.28)] transition-all duration-200 ease-out ${
              shown ? 'translate-y-0 opacity-100' : '-translate-y-3 opacity-0'
            }`}
            style={{ backgroundImage: TONES[item.tone] }}
          >
            <span className="mt-px shrink-0">{ICONS[item.tone]}</span>
            <span className="min-w-0 flex-1 leading-snug">{item.message}</span>
            <button
              type="button"
              onClick={hide}
              aria-label="Dismiss"
              className="-mr-1 shrink-0 rounded-full p-0.5 text-white/80"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      ) : null}
    </ToastContext.Provider>
  );
}

const TONES: Record<ToastTone, string> = {
  info: 'linear-gradient(100deg, #7e22ce, #9333ea)',
  warn: 'linear-gradient(100deg, #b45309, #e0a92e)',
  success: 'linear-gradient(100deg, #047857, #059669)',
};

const ICONS: Record<ToastTone, ReactNode> = {
  info: <Info className="h-[18px] w-[18px]" />,
  warn: <CircleAlert className="h-[18px] w-[18px]" />,
  success: <CircleCheck className="h-[18px] w-[18px]" />,
};

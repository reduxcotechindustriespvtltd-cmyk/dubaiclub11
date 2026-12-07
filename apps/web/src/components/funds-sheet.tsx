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
import Link from 'next/link';
import { Wallet } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { play } from '@/lib/feedback';
import { formatRupees } from '@/lib/format';
import { MAX_CASHBACK_PERCENT, inrExact } from '@/lib/upi';

/**
 * The balance a game may be opened on.
 *
 * Its own figure, not the smallest deposit: the two are set for different reasons, and
 * the deposit minimum has moved independently of this before. The smallest deposit is
 * comfortably above it, so anyone sent to top up clears this on the way back.
 */
export const MIN_TO_PLAY = 110;

interface FundsSheetValue {
  /**
   * Whether there is enough to open a game. When there is not it raises the sheet and
   * returns false, so a caller reads as `if (!canPlay(label)) return;`.
   */
  canPlay: (label?: string) => boolean;
}

const FundsSheetContext = createContext<FundsSheetValue | null>(null);

export function useFundsSheet(): FundsSheetValue {
  const value = useContext(FundsSheetContext);
  if (!value) throw new Error('useFundsSheet must be used inside FundsSheetProvider');
  return value;
}

/**
 * The prompt shown when a balance is too small to open a game.
 *
 * It is a gate on the way in rather than a message after a refused bet: a player who
 * gets as far as a game screen with nothing to stake has been walked into a dead end.
 * Nothing here may suggest that depositing is a way to be paid.
 */
export function FundsSheetProvider({ children }: { children: ReactNode }) {
  const { player } = useAuth();
  const [label, setLabel] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  // Kept apart from `open` so the panel can slide out before it is unmounted.
  const [mounted, setMounted] = useState(false);

  const close = useCallback(() => {
    setOpen(false);
    setTimeout(() => setMounted(false), 220);
  }, []);

  const canPlay = useCallback(
    (name?: string) => {
      // Signed out is the auth sheet's business, not this one's.
      if (!player) return true;
      if (Number(player.balance) >= MIN_TO_PLAY) return true;

      setLabel(name ?? null);
      setMounted(true);
      play('tap');
      requestAnimationFrame(() => requestAnimationFrame(() => setOpen(true)));
      return false;
    },
    [player],
  );

  const value = useMemo(() => ({ canPlay }), [canPlay]);

  return (
    <FundsSheetContext.Provider value={value}>
      {children}
      {mounted ? (
        <Sheet open={open} label={label} balance={player?.balance ?? '0'} onClose={close} />
      ) : null}
    </FundsSheetContext.Provider>
  );
}

function Sheet({
  open,
  label,
  balance,
  onClose,
}: {
  open: boolean;
  label: string | null;
  balance: string;
  onClose: () => void;
}) {
  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  const held = Number(balance);
  const toGo = Math.max(0, MIN_TO_PLAY - held);

  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal aria-label="Add Rupees to play">
      <button
        type="button"
        aria-label="Close"
        onClick={onClose}
        className={`absolute inset-0 bg-black/45 backdrop-blur-sm transition-opacity duration-200 ${
          open ? 'opacity-100' : 'opacity-0'
        }`}
      />

      <div
        className={`absolute inset-x-0 bottom-0 mx-auto max-w-screen-sm rounded-t-3xl bg-surface-raised px-6 pb-[calc(2.25rem+env(safe-area-inset-bottom,0px))] pt-7 shadow-[0_-8px_40px_rgba(0,0,0,0.35)] transition-transform duration-200 ease-out ${
          open ? 'translate-y-0' : 'translate-y-full'
        }`}
      >
        <span className="mx-auto mb-5 block h-1.5 w-10 rounded-full bg-line" aria-hidden />

        <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-brand-soft text-brand">
          <Wallet className="h-8 w-8" />
        </span>

        <h2 className="mt-4 text-center text-[22px] font-extrabold tracking-tight">
          You need at least {inrExact(MIN_TO_PLAY)}
        </h2>

        <p className="mx-auto mt-2 max-w-[21rem] text-center text-[15px] leading-relaxed text-ink-muted">
          {label ? `${label} opens` : 'Games open'} once your wallet holds{' '}
          {formatRupees(String(MIN_TO_PLAY))} Rupees. You have{' '}
          <b className="text-ink">{formatRupees(balance)}</b>
          {toGo > 0 ? <> — {formatRupees(String(toGo))} to go.</> : '.'}
        </p>

        <div className="mt-4 h-2 overflow-hidden rounded-full bg-line">
          <div
            className="h-full rounded-full bg-brand transition-all"
            style={{ width: `${Math.min(100, (held / MIN_TO_PLAY) * 100)}%` }}
          />
        </div>

        <Link
          href="/wallet/deposit"
          onClick={onClose}
          className="btn-primary mt-5 w-full py-3.5 text-[16px]"
        >
          Add Rupees
        </Link>
        <p className="mt-2 text-center text-[13px] text-ink-muted">
          Deposits earn up to {MAX_CASHBACK_PERCENT}% cashback.
        </p>

        <button
          type="button"
          onClick={onClose}
          className="mt-3 w-full py-2.5 text-[14px] font-semibold text-ink-muted"
        >
          Not now
        </button>
      </div>
    </div>
  );
}

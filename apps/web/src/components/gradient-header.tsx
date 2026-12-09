'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ChevronLeft } from 'lucide-react';

/**
 * The brand-gradient header these screens share: a back arrow, a title, an optional
 * action, and whatever the screen puts underneath.
 *
 * The background is the reference artwork rebuilt in CSS rather than shipped as an
 * image: vertical panels of lighter purple with thin gold seams between them. Doing it
 * in gradients keeps it sharp at any width, costs nothing to download, and means the
 * header can keep growing with its contents.
 *
 * The panel overlays are deliberately faint. White text sits on this, and lightening
 * the purple any further takes the small labels below the contrast they need.
 */
const HEADER_BACKGROUND = [
  // Gold seams, at the panel edges.
  'linear-gradient(104deg, transparent 17.4%, rgba(226,166,58,0.65) 18.3%, rgba(255,222,140,0.95) 18.8%, rgba(226,166,58,0.6) 19.3%, transparent 20.2%)',
  'linear-gradient(104deg, transparent 51.4%, rgba(222,160,52,0.5) 52.2%, rgba(255,218,130,0.8) 52.7%, transparent 53.6%)',
  'linear-gradient(104deg, transparent 80.6%, rgba(226,166,58,0.55) 81.4%, rgba(255,222,140,0.85) 81.9%, transparent 82.9%)',
  // The panels themselves, as bands of light.
  'linear-gradient(104deg, rgba(255,255,255,0.14) 0 12%, rgba(255,255,255,0) 12% 26%, rgba(255,255,255,0.1) 26% 40%, rgba(255,255,255,0) 40% 58%, rgba(255,255,255,0.13) 58% 69%, rgba(255,255,255,0) 69% 86%, rgba(255,255,255,0.09) 86% 100%)',
  // The purple underneath.
  'linear-gradient(168deg, #a855f7 0%, #9333ea 42%, #6b21a8 100%)',
].join(', ');
export function GradientHeader({
  title,
  action,
  children,
  onBack,
  showBack = true,
}: {
  title: string;
  action?: React.ReactNode;
  children?: React.ReactNode;
  onBack?: () => void;
  /**
   * Off for the screens the tab bar leads to. A back arrow on a tab root points at
   * whatever happened to be on the stack, which is rarely where the player expects
   * to land, and the tabs are already the way out.
   */
  showBack?: boolean;
}) {
  const router = useRouter();

  return (
    <header className="px-4 pb-7 pt-3 text-white" style={{ backgroundImage: HEADER_BACKGROUND }}>
      <div className="relative flex items-center justify-between gap-2">
        {showBack ? (
          <button
            type="button"
            onClick={() => (onBack ? onBack() : router.back())}
            aria-label="Go back"
            className="-ml-1 grid h-9 w-9 place-items-center"
          >
            <ChevronLeft className="h-6 w-6" />
          </button>
        ) : (
          <span className="h-9 w-9" aria-hidden />
        )}
        {/* Centred on the header, not between the two slots: an action wider than the
            back arrow would otherwise push the title off-centre. */}
        {/* px-20 keeps the centred title clear of the back arrow and of a wide action
            ("Withdrawal history") on a 320px screen, where the two would otherwise
            overlap. Symmetric, so the title stays centred on the header itself. */}
        <h1 className="pointer-events-none absolute inset-x-0 truncate px-20 text-center text-lg font-bold">
          {title}
        </h1>
        <div className="relative flex min-w-9 justify-end">{action}</div>
      </div>
      {children}
    </header>
  );
}

/** A ring showing one share of a whole, with the figure in the middle. */
export function Donut({
  percent,
  colour,
  label,
  value,
  size = 112,
}: {
  percent: number;
  colour: string;
  label: string;
  value: string;
  size?: number;
}) {
  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  const filled = Math.max(0, Math.min(100, percent));

  return (
    <div className="flex flex-col items-center gap-2">
      <div className="relative" style={{ width: size, height: size }}>
        <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90" aria-hidden>
          <circle
            cx="50"
            cy="50"
            r={radius}
            fill="none"
            stroke="rgb(var(--line))"
            strokeWidth="8"
          />
          <circle
            cx="50"
            cy="50"
            r={radius}
            fill="none"
            stroke={colour}
            strokeWidth="8"
            strokeLinecap="round"
            strokeDasharray={`${(filled / 100) * circumference} ${circumference}`}
            className="transition-[stroke-dasharray] duration-500"
          />
        </svg>
        <span className="absolute inset-0 grid place-items-center text-lg font-extrabold tabular">
          {Math.round(filled)}%
        </span>
      </div>
      <div className="text-center">
        <p className="text-[15px] font-bold tabular">{value}</p>
        <p className="text-[13px] text-ink-muted">{label}</p>
      </div>
    </div>
  );
}

/** One of the icon shortcuts under a balance card. */
export function IconTile({
  icon,
  label,
  tone,
  onClick,
  href,
  disabled,
}: {
  icon: React.ReactNode;
  label: string;
  tone: string;
  onClick?: () => void;
  href?: string;
  disabled?: boolean;
}) {
  const inner = (
    <>
      <span
        className={`grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br ${tone} text-white shadow-[0_4px_10px_rgba(16,24,40,0.12)]`}
      >
        {icon}
      </span>
      <span className="whitespace-pre-line text-center text-[13px] font-semibold leading-tight">
        {label}
      </span>
    </>
  );

  const className = `flex w-20 flex-col items-center gap-2 ${disabled ? 'opacity-45' : ''}`;

  if (href && !disabled) {
    // A plain <a> would reload the whole app. The access token only lives in memory, so
    // every reload has to restore the session over the refresh cookie — and a shortcut
    // that throws the player at the sign-in sheet whenever that one request is slow,
    // offline or throttled is not a shortcut. Link navigates in place and keeps it.
    return (
      <Link href={href} className={className}>
        {inner}
      </Link>
    );
  }

  return (
    <button type="button" onClick={onClick} disabled={disabled} className={className}>
      {inner}
    </button>
  );
}

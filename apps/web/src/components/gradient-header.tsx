'use client';

import { useRouter } from 'next/navigation';
import { ChevronLeft } from 'lucide-react';

/**
 * The brand-gradient header these screens share: a back arrow, a title, an optional
 * action, and whatever the screen puts underneath.
 */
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
    <header
      className="px-4 pb-7 pt-3 text-white"
      style={{
        backgroundImage: 'linear-gradient(160deg, #8b5cf6 0%, #7c3aed 45%, #5b21b6 100%)',
      }}
    >
      <div className="flex items-center justify-between gap-2">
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
        <h1 className="text-lg font-bold">{title}</h1>
        <div className="flex min-w-9 justify-end">{action}</div>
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
          <circle cx="50" cy="50" r={radius} fill="none" stroke="rgb(var(--line))" strokeWidth="8" />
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
    return (
      <a href={href} className={className}>
        {inner}
      </a>
    );
  }

  return (
    <button type="button" onClick={onClick} disabled={disabled} className={className}>
      {inner}
    </button>
  );
}

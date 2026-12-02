/**
 * The spinner that sits inside a button while its request is in flight.
 *
 * Buttons that only grey out while they work read as broken on a slow connection — the
 * tap did something, but nothing on screen says so. This is deliberately small and
 * inline: the button keeps its size and its label, so nothing jumps.
 */
export function Spinner({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg
      className={`animate-spin ${className}`}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden
    >
      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" />
      <path
        d="M22 12a10 10 0 0 0-10-10"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
      />
    </svg>
  );
}

/**
 * A button that shows it is working. `busy` disables it and swaps in the spinner, so no
 * screen has to remember to do both.
 */
export function ActionButton({
  busy,
  disabled,
  onClick,
  className = '',
  children,
  type = 'button',
}: {
  busy?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  className?: string;
  children: React.ReactNode;
  type?: 'button' | 'submit';
}) {
  return (
    <button
      type={type}
      disabled={busy || disabled}
      onClick={onClick}
      aria-busy={busy}
      className={`inline-flex items-center justify-center gap-2 ${className}`}
    >
      {busy ? <Spinner /> : null}
      {children}
    </button>
  );
}

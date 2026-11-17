import Link from 'next/link';

/** Small shared pieces, so every screen uses the same spacing, radius and type scale. */

export function Card({
  className = '',
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return <section className={`card ${className}`}>{children}</section>;
}

export function SectionHeading({
  title,
  action,
}: {
  title: string;
  action?: { href: string; label: string };
}) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      <h2 className="flex items-center gap-2 text-[13px] font-bold uppercase tracking-[0.14em] text-ink-muted">
        <span aria-hidden className="h-4 w-1 rounded-full bg-game-violet" />
        {title}
      </h2>
      {action ? (
        <Link href={action.href} className="text-xs font-semibold text-game-violet">
          {action.label}
        </Link>
      ) : null}
    </div>
  );
}

export function Stat({
  label,
  value,
  tone = 'default',
}: {
  label: string;
  value: React.ReactNode;
  tone?: 'default' | 'win' | 'loss';
}) {
  const colour =
    tone === 'win' ? 'text-game-green' : tone === 'loss' ? 'text-game-red' : 'text-ink';
  return (
    <div className="card-sunken p-3">
      <p className="label-muted">{label}</p>
      <p className={`mt-0.5 text-lg font-bold tabular ${colour}`}>{value}</p>
    </div>
  );
}

/**
 * What a signed-out player sees on a game screen. Before this existed the originals
 * rendered their title and then nothing at all, which looked like a broken page.
 */
export function SignInCta({ message }: { message: string }) {
  return (
    <div className="card mt-2 p-6 text-center">
      <p className="text-sm text-ink-muted">{message}</p>
      <div className="mt-4 flex flex-col gap-2">
        <Link href="/register" className="btn-primary px-6 py-3">
          Create an account — 1,000 free coins
        </Link>
        <Link href="/login" className="btn-secondary px-6 py-2.5 text-sm">
          I already have an account
        </Link>
      </div>
    </div>
  );
}

/** The one-line outcome under a game. Wording is relied on by the end-to-end suite. */
export function Outcome({
  tone,
  children,
}: {
  tone: 'win' | 'loss' | 'neutral';
  children: React.ReactNode;
}) {
  const colour =
    tone === 'win' ? 'text-game-green' : tone === 'loss' ? 'text-game-red' : 'text-ink-muted';
  return (
    <p
      key={String(children)}
      className={`animate-fade-up text-center text-sm font-semibold ${colour}`}
    >
      {children}
    </p>
  );
}

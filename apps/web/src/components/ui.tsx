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
    <div className="card px-3 py-2.5">
      <p className="label-muted">{label}</p>
      <p className={`mt-1 text-lg font-bold tabular ${colour}`}>{value}</p>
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

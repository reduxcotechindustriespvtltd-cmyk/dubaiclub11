import Link from 'next/link';

/** Common frame for the single-player games: title, fairness link, children. */
export function GameShell({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <div className="px-4 py-4">
      <header className="mb-4">
        <h1 className="text-xl font-bold">{title}</h1>
        <p className="text-sm text-ink-muted">{subtitle}</p>
        <Link
          href="/profile/seeds"
          className="mt-1 inline-block text-xs text-ink-muted underline underline-offset-2"
        >
          Your seeds and fairness settings
        </Link>
      </header>
      {children}
    </div>
  );
}

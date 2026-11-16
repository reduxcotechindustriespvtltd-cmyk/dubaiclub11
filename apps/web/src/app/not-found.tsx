import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="px-4 py-16 text-center">
      <h1 className="text-xl font-bold">Page not found</h1>
      <p className="mt-2 text-sm text-ink-muted">That page does not exist.</p>
      <Link
        href="/"
        className="mt-6 inline-block rounded-full bg-game-violet px-6 py-2.5 text-sm font-semibold text-white"
      >
        Back to the lobby
      </Link>
    </div>
  );
}

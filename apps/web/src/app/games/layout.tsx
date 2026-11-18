'use client';

import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';

/**
 * Every game screen is behind this.
 *
 * A signed-out visitor never reaches one: no board, no round, no bet controls, not even
 * the screen's frame. They are sent to sign in and returned to the game they asked for.
 *
 * The check is the session itself rather than a cookie read in middleware, because the
 * site and the API are served from different domains in production and the refresh
 * cookie is not necessarily visible to the site's own origin.
 */
export default function GamesLayout({ children }: { children: React.ReactNode }) {
  const { player, loading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (loading || player) return;
    // Back to the lobby, with the sheet asking for a sign-in over it. The game screen
    // itself is never rendered for a signed-out visitor.
    router.replace(`/?login=${encodeURIComponent(pathname)}`);
  }, [loading, player, pathname, router]);

  if (loading) {
    return (
      <div className="space-y-4 px-4 py-4" aria-busy>
        <div className="skeleton h-40 rounded-xl" />
        <div className="skeleton h-56 rounded-xl" />
      </div>
    );
  }

  if (!player) {
    return (
      <div className="px-4 py-10 text-center text-sm text-ink-muted">Sign in to play…</div>
    );
  }

  return <>{children}</>;
}

/**
 * Loading placeholders.
 *
 * The rule everywhere below: a placeholder is the same size and shape as the thing it
 * stands in for. A spinner in the middle of an empty page tells a player nothing and
 * then shoves the content under their thumb when it arrives; a block the size of the
 * lobby's tiles tells them what is coming and leaves it exactly where they expected.
 */

export function Skeleton({ className = '' }: { className?: string }) {
  return <div aria-hidden className={`skeleton ${className}`} />;
}

/** A rail or grid of game tiles, matching GameTile's 36-unit height. */
export function TileSkeletons({ count = 4 }: { count?: number }) {
  return (
    <ul className="grid grid-cols-2 gap-3 px-4">
      {Array.from({ length: count }, (_, i) => (
        <li key={i}>
          <Skeleton className="h-36 w-full" />
        </li>
      ))}
    </ul>
  );
}

/** A section heading plus its tiles. */
export function SectionSkeleton({ tiles = 4 }: { tiles?: number }) {
  return (
    <section className="space-y-3">
      <div className="flex items-center gap-2.5 px-4">
        <Skeleton className="h-7 w-7 rounded-lg" />
        <div className="flex-1 space-y-1.5">
          <Skeleton className="h-4 w-32 rounded" />
          <Skeleton className="h-3 w-56 max-w-[70%] rounded" />
        </div>
      </div>
      <TileSkeletons count={tiles} />
    </section>
  );
}

/** Stacked list rows: transactions, missions, notifications, leaderboard places. */
export function RowSkeletons({
  count = 5,
  className = '',
}: {
  count?: number;
  className?: string;
}) {
  return (
    <div className={`space-y-2 ${className}`}>
      {Array.from({ length: count }, (_, i) => (
        <Skeleton key={i} className="h-16 w-full" />
      ))}
    </div>
  );
}

/**
 * The frame of a game screen: artwork header, board, controls. Used by the route's
 * loading file, so navigating to a game paints the shape of it immediately instead of
 * leaving the player on the lobby wondering whether the tap registered.
 */
export function GameScreenSkeleton() {
  return (
    <div className="space-y-4 px-4 py-4">
      <Skeleton className="h-40 w-full" />
      <Skeleton className="h-56 w-full" />
      <div className="grid grid-cols-3 gap-3">
        <Skeleton className="h-16" />
        <Skeleton className="h-16" />
        <Skeleton className="h-16" />
      </div>
      <Skeleton className="h-24 w-full" />
      <Skeleton className="h-14 w-full" />
    </div>
  );
}

/** Stand-in for the stake picker while the server's limits are still on their way. */
/**
 * The stake picker before a game's rules arrive — and, when they refuse to arrive, in
 * place of it.
 *
 * The failure case is the point. A game whose rules never load has nothing honest to
 * put on screen, and the wrong answer is to leave two grey bars pulsing until the
 * player gives up and decides the site is broken. Saying so and offering the button
 * costs one line and turns a dead end into a retry.
 */
export function BetPanelSkeleton({
  error,
  onRetry,
}: {
  error?: string | null;
  onRetry?: () => void;
} = {}) {
  if (error) {
    return (
      <div className="card space-y-2 p-4 text-center">
        <p className="text-sm font-semibold">This game did not load</p>
        <p className="text-[13px] text-ink-muted">{error}</p>
        {onRetry ? (
          <button type="button" onClick={onRetry} className="btn-primary w-full py-2.5">
            Try again
          </button>
        ) : null}
      </div>
    );
  }

  return (
    <div className="space-y-2" aria-busy>
      <Skeleton className="h-11 w-full" />
      <Skeleton className="h-9 w-full" />
    </div>
  );
}

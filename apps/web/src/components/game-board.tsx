/**
 * The play surface.
 *
 * Each game's board is tinted with its own palette — the same one its cover art uses —
 * so a screen reads as that game rather than as a generic dark card. The tint is a flat
 * wash at low opacity: enough to colour the surface, not enough to fight the pieces on
 * it or to dim text below contrast.
 */

const TINT: Record<string, string> = {
  dice: 'from-sky-500/12 to-blue-700/10',
  mines: 'from-slate-400/10 to-slate-700/10',
  limbo: 'from-fuchsia-500/12 to-purple-700/10',
  plinko: 'from-amber-400/12 to-orange-600/10',
  keno: 'from-teal-400/12 to-emerald-700/10',
  skyward: 'from-orange-500/12 to-rose-700/10',
  colour: 'from-violet-500/12 to-indigo-700/10',
  tower: 'from-amber-500/12 to-purple-700/10',
  fortune: 'from-yellow-400/12 to-purple-700/10',
  roulette: 'from-emerald-500/12 to-indigo-700/10',
  'andar-bahar': 'from-purple-500/12 to-emerald-700/10',
  'dragon-tiger': 'from-red-500/12 to-amber-600/10',
  lucky7: 'from-blue-500/12 to-purple-700/10',
  'desert-gold': 'from-amber-400/14 to-orange-700/10',
};

export function GameBoard({
  game,
  className = '',
  children,
}: {
  game: string;
  className?: string;
  children: React.ReactNode;
}) {
  // The frame owns the tint and the edge; the layout classes go on the content itself,
  // so a board's pieces stay direct children of the element that lays them out.
  return (
    <section className="relative overflow-hidden rounded-xl border border-line bg-surface-raised">
      <div
        aria-hidden
        className={`pointer-events-none absolute inset-0 bg-gradient-to-br ${
          TINT[game] ?? 'from-white/5 to-transparent'
        }`}
      />
      {/* A hairline highlight along the top edge: the board reads as lit from above. */}
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-px bg-white/10" />
      <div className={`relative ${className}`}>{children}</div>
    </section>
  );
}

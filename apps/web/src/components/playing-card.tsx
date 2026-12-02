/**
 * One card, drawn from the name the API sends: a rank followed by a suit letter, so
 * `10H` is the ten of hearts. The card games all speak that shorthand, and this is the
 * only place that knows how to turn it into something to look at.
 */
const SUITS: Record<string, { glyph: string; red: boolean }> = {
  S: { glyph: '♠', red: false },
  H: { glyph: '♥', red: true },
  D: { glyph: '♦', red: true },
  C: { glyph: '♣', red: false },
};

export function PlayingCard({
  card,
  size = 'md',
  highlight = false,
}: {
  /** A card name such as `QD`, or null for a card still face down. */
  card: string | null;
  size?: 'sm' | 'md' | 'lg';
  highlight?: boolean;
}) {
  const box =
    size === 'lg'
      ? 'h-28 w-20 text-3xl'
      : size === 'sm'
        ? 'h-12 w-9 text-sm'
        : 'h-20 w-14 text-xl';

  if (!card) {
    return (
      <div
        aria-hidden
        className={`${box} shrink-0 rounded-lg border border-white/15 bg-gradient-to-br from-brand to-game-violet shadow-card`}
      />
    );
  }

  const rank = card.slice(0, -1);
  const suit = SUITS[card.slice(-1)] ?? { glyph: '?', red: false };

  return (
    <div
      className={`${box} relative shrink-0 rounded-lg bg-white shadow-card ring-1 ring-black/10 ${
        highlight ? 'animate-flip ring-2 ring-game-green' : ''
      }`}
      aria-label={card}
    >
      <span
        className={`absolute left-1 top-0.5 font-extrabold leading-tight ${
          suit.red ? 'text-game-red' : 'text-slate-900'
        }`}
      >
        {rank}
      </span>
      <span
        aria-hidden
        className={`absolute bottom-0.5 right-1 leading-none ${
          suit.red ? 'text-game-red' : 'text-slate-900'
        }`}
      >
        {suit.glyph}
      </span>
    </div>
  );
}

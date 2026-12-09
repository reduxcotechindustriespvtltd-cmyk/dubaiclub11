import { coloursForDigit, sizeForDigit } from '@gamezone/game-math';

const SWATCH: Record<string, string> = {
  GREEN: 'bg-game-green',
  RED: 'bg-game-red',
  VIOLET: 'bg-game-violet',
};

/** One result chip: the digit, coloured by the mapping, split when it is also violet. */
export function ResultChip({ digit }: { digit: number }) {
  const colours = coloursForDigit(digit);
  const primary = colours[0] as string;
  const secondary = colours[1];

  return (
    <div className="relative h-8 w-8 shrink-0 overflow-hidden rounded-full">
      <div className={`absolute inset-0 ${SWATCH[primary]}`} />
      {secondary ? (
        <div
          className={`absolute inset-0 ${SWATCH[secondary]}`}
          style={{ clipPath: 'polygon(100% 0, 100% 100%, 0 100%)' }}
        />
      ) : null}
      <span className="relative flex h-full w-full items-center justify-center text-sm font-bold text-white">
        {digit}
      </span>
    </div>
  );
}

export function ResultStrip({ results }: { results: Array<{ period: string; result: number }> }) {
  if (results.length === 0) {
    return <p className="px-4 py-3 text-sm text-ink-muted">No results yet.</p>;
  }

  return (
    <div className="flex gap-2 overflow-x-auto px-4 py-3">
      {results.map((entry) => (
        <ResultChip key={entry.period} digit={entry.result} />
      ))}
    </div>
  );
}

/** The trend view: how the last rounds split between big and small. */
export function TrendChart({ results }: { results: Array<{ period: string; result: number }> }) {
  const recent = results.slice(0, 20).reverse();
  if (recent.length === 0) return null;

  return (
    <div className="px-4 py-3">
      <div className="mb-2 flex items-center justify-between text-xs text-ink-muted">
        <span>Trend (oldest to newest)</span>
        <span>
          {recent.filter((r) => r.result >= 5).length} big /{' '}
          {recent.filter((r) => r.result < 5).length} small
        </span>
      </div>
      <div className="flex items-end gap-1" aria-hidden>
        {recent.map((entry) => (
          <div
            key={entry.period}
            className={`flex-1 rounded-sm ${
              sizeForDigit(entry.result) === 'BIG' ? 'bg-game-green' : 'bg-game-red'
            }`}
            style={{ height: `${12 + entry.result * 3}px` }}
            title={`${entry.period}: ${entry.result}`}
          />
        ))}
      </div>
    </div>
  );
}

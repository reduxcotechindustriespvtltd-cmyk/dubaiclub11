/** Rupees are integers held as strings end to end; never parse them into a float. */
export function formatRupees(value: string | bigint): string {
  const digits = typeof value === 'bigint' ? value.toString() : value;
  const negative = digits.startsWith('-');
  const body = negative ? digits.slice(1) : digits;
  const grouped = body.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return negative ? `-${grouped}` : grouped;
}

export function formatCountdown(msRemaining: number): string {
  const total = Math.max(0, Math.ceil(msRemaining / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

/**
 * A human wait, for things measured in hours rather than seconds. formatCountdown is for
 * round timers; using it for a twelve-hour wait renders "726:09", which reads as nonsense.
 */
export function formatWait(msRemaining: number): string {
  const total = Math.max(0, Math.ceil(msRemaining / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;

  if (hours > 0) return `${hours}h ${String(minutes).padStart(2, '0')}m`;
  if (minutes > 0) return `${minutes}m ${String(seconds).padStart(2, '0')}s`;
  return `${seconds}s`;
}

export function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

/**
 * An SVG coordinate, rounded.
 *
 * Trigonometry does not have to produce the identical last digit in Node and in the
 * browser, and React compares rendered attributes as strings: one extra digit is a
 * hydration mismatch warning on every page that draws a wheel. Three decimals is far
 * finer than a pixel at any size these are drawn at.
 */
export function svgCoord(value: number): number {
  return Math.round(value * 1000) / 1000;
}

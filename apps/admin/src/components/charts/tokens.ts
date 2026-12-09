/**
 * Chart parameters, kept apart from the charts themselves.
 *
 * The two series hues are the reference palette's blue and orange, darkened a step
 * for a white surface. They stay far enough apart to be told apart by a colourblind
 * reader, which is the reason they are not simply the brand violet twice over: two
 * series a reader cannot separate are one series drawn badly.
 */
export const SERIES = {
  staked: '#1d6fd0',
  won: '#c2450f',
  players: '#0f7f58',
} as const;

/**
 * The ink the charts draw their labels, axes and grid in.
 *
 * These were white, for a panel that used to be dark. Left alone, every axis label on
 * the dashboard would be white on white — charts that look blank rather than broken,
 * which is the worse of the two because nobody reports it.
 */
export const CHART_INK = {
  primary: 'rgba(0,0,0,0.85)',
  secondary: 'rgba(0,0,0,0.60)',
  muted: 'rgba(0,0,0,0.40)',
  grid: 'rgba(0,0,0,0.09)',
  surface: '#ffffff',
} as const;

/**
 * An amount of money, written as money.
 *
 * Rupees are integers held as strings; never parse one into a float for arithmetic.
 * Only the display goes through Number, and only at the point of rendering.
 *
 * The sign and the Indian grouping are part of the number rather than something each
 * screen remembers to add. Without them a staked total read "1,249" in American
 * grouping, sitting beside bet counts and percentages with nothing to say which was
 * which.
 */
export function Rupees(value: string | number): string {
  const amount = Number(value);
  return `${amount < 0 ? '-' : ''}\u20B9${Math.abs(amount).toLocaleString('en-IN')}`;
}

/** 12,400 → 12.4k, for an axis that has to fit. */
export function compact(value: number): string {
  if (Math.abs(value) >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (Math.abs(value) >= 1_000) return `${(value / 1_000).toFixed(1)}k`;
  return String(Math.round(value));
}

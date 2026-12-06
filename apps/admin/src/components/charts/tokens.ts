/**
 * Chart parameters, kept apart from the charts themselves.
 *
 * The two series hues are the validated dark-surface steps from the reference palette
 * (blue slot 1, orange slot 2), checked against this panel's #141414 surface: adjacent
 * CVD ΔE 26.8, normal-vision ΔE 31.8, both well clear of their floors. Do not swap them
 * for brand violet — violet against this surface fails the contrast check, and the two
 * series would stop being distinguishable to a colourblind reader.
 */
export const SERIES = {
  staked: '#3987e5',
  won: '#d95926',
  players: '#199e70',
} as const;

export const CHART_INK = {
  primary: 'rgba(255,255,255,0.88)',
  secondary: 'rgba(255,255,255,0.55)',
  muted: 'rgba(255,255,255,0.35)',
  grid: 'rgba(255,255,255,0.08)',
  surface: '#141414',
} as const;

/** Rupees are integers held as strings; never parse one into a float for arithmetic. */
export function Rupees(value: string | number): string {
  return Number(value).toLocaleString('en-US');
}

/** 12,400 → 12.4k, for an axis that has to fit. */
export function compact(value: number): string {
  if (Math.abs(value) >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (Math.abs(value) >= 1_000) return `${(value / 1_000).toFixed(1)}k`;
  return String(Math.round(value));
}

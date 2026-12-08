'use client';

import { fill, type Mode, type ModeConfig, type ModeState } from '@/lib/use-game-mode';

/**
 * The difficulty badge, the per-bet info line, and the progress counter.
 *
 * Three separate pieces drawn together, and deliberately not one. The badge text is
 * yours to write; the info line is not derived from it, so no wording ever removes the
 * chance, the payout and the return a player is about to bet into. None of the three has
 * a switch that hides it — the colours, the words and the position are configurable, the
 * fact of them is not.
 */

const SIZES: Record<string, string> = {
  sm: 'text-[10px] px-2 py-0.5',
  md: 'text-[11px] px-2.5 py-1',
  lg: 'text-[13px] px-3 py-1.5',
};

const ANIMATIONS: Record<string, string> = {
  none: '',
  pulse: 'animate-pulse',
  // A ring rather than a keyframe: a glow that moves is a pulse by another name.
  glow: 'ring-2 ring-offset-1 ring-current',
};

export function ModeBadge({
  config,
  mode,
  className = '',
}: {
  config: ModeConfig;
  mode: Mode;
  className?: string;
}) {
  const { badge } = config;
  const icon = badge.icon[mode];

  return (
    <span
      // The colours come from the server, which has already checked them for contrast,
      // so there is no palette decision to make here.
      className={`inline-flex shrink-0 items-center gap-1 rounded-full font-extrabold uppercase tracking-wide ${
        SIZES[badge.size] ?? SIZES.md
      } ${mode === 'HARD' ? (ANIMATIONS[badge.animationHard] ?? '') : ''} ${className}`}
      style={{ backgroundColor: badge.color[mode], color: badge.textColor[mode] }}
      aria-label={`Difficulty: ${badge.text[mode]}`}
    >
      {icon ? (
        icon.startsWith('http') || icon.startsWith('/') ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={icon} alt="" className="h-3.5 w-3.5 object-contain" />
        ) : (
          <span aria-hidden>{icon}</span>
        )
      ) : null}
      {badge.text[mode]}
    </span>
  );
}

/**
 * What this particular bet is worth, in the player's own terms.
 *
 * Rendered from its own template with its own placeholders, never from the badge text,
 * so a badge renamed to anything at all still sits beside the real numbers.
 */
export function ModeInfoLine({
  config,
  mode,
  winChance,
  multiplier,
  rtp,
  className = '',
}: {
  config: ModeConfig;
  mode: Mode;
  winChance: number | string | null;
  multiplier: number | string | null;
  rtp: number | null;
  className?: string;
}) {
  const round = (value: number | string | null) =>
    value === null ? null : typeof value === 'number' ? Number(value.toFixed(2)) : value;

  return (
    <span className={`text-[11px] leading-snug text-ink-muted ${className}`}>
      {fill(config.texts.infoLine, {
        mode: config.badge.text[mode],
        winChance: round(winChance),
        multiplier: round(multiplier),
        rtp: rtp === null ? null : Number(rtp.toFixed(2)),
      })}
    </span>
  );
}

/** How close the player is to the switch. Hidden only once there is nothing left to count. */
export function ModeCounter({
  config,
  state,
  className = '',
}: {
  config: ModeConfig;
  state: ModeState;
  className?: string;
}) {
  if (state.mode === 'HARD' || state.betsUntilHard <= 0) return null;

  return (
    <p className={`text-[11px] leading-snug text-ink-muted ${className}`}>
      {fill(config.texts.counter, {
        betsLeft: state.betsUntilHard,
        trigger: state.triggerBets,
      })}
    </p>
  );
}

/**
 * The three together, in the arrangement the configuration asks for.
 *
 * `above_bet_button` is a position a caller honours by where it places this, so all
 * three layouts are the same element in a different parent.
 */
export function ModeStrip({
  config,
  state,
  winChance,
  multiplier,
  rtp,
}: {
  config: ModeConfig | null;
  state: ModeState | null;
  winChance?: number | string | null;
  multiplier?: number | string | null;
  rtp?: number | null;
}) {
  if (!config || !state || !state.enabled) return null;

  const alignRight = config.badge.position === 'top_right';

  return (
    <div
      className={`mb-3 flex flex-wrap items-center gap-x-2 gap-y-1 ${
        alignRight ? 'justify-end text-right' : 'justify-start'
      }`}
    >
      <ModeBadge config={config} mode={state.mode} />
      <ModeInfoLine
        config={config}
        mode={state.mode}
        winChance={winChance ?? null}
        multiplier={multiplier ?? null}
        rtp={rtp ?? null}
      />
      <ModeCounter config={config} state={state} className="basis-full" />
    </div>
  );
}

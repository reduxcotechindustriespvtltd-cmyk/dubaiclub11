'use client';

import { useCallback, useEffect, useState } from 'react';
import { api } from './api';

/**
 * Difficulty, as the server describes it.
 *
 * Every figure here comes from the API, which reads the same configuration the bets are
 * settled against. The browser holds no copy and no build-time environment of its own,
 * so changing `.env` and restarting the API changes what the site shows without the
 * frontend being rebuilt.
 */
export type Mode = 'NORMAL' | 'HARD';

export interface ModeState {
  mode: Mode;
  settledBets: number;
  triggerBets: number;
  betsUntilHard: number;
  enabled: boolean;
  reset: 'never' | 'daily' | 'per_session';
  /** Which popup, if any, is due right now. */
  popup: 'hard' | 'warning' | null;
}

export interface BadgeConfig {
  text: Record<Mode, string>;
  color: Record<Mode, string>;
  textColor: Record<Mode, string>;
  icon: Record<Mode, string | null>;
  size: 'sm' | 'md' | 'lg';
  position: 'top_left' | 'top_right' | 'above_bet_button';
  animationHard: 'none' | 'pulse' | 'glow';
}

export interface PopupConfig {
  enabled: boolean;
  show: string;
  durationMs: number;
  dismissible: boolean;
  animation: 'none' | 'fade' | 'zoom' | 'shake' | 'confetti';
  themeColor: string;
  imageUrl: string | null;
  soundEnabled: boolean;
  position: 'center' | 'top' | 'bottom';
  title: string;
  body: string;
  buttonText: string;
  warning: { enabled: boolean; atBetsLeft: number; title: string; body: string };
}

export interface ModeConfig {
  enabled: boolean;
  triggerBets: number;
  reset: string;
  badge: BadgeConfig;
  popup: PopupConfig;
  texts: {
    counter: string;
    infoLine: string;
    fairnessHeading: string;
    fairnessBody: string;
  };
  games: Record<
    string,
    { enabled: boolean; rtp: Record<Mode, number>; rtpPercent: Record<Mode, number> }
  >;
  hard: Record<string, unknown>;
}

/**
 * Fills {placeholders}.
 *
 * A token with no value is left as written rather than blanked: a sentence reading
 * "{rtp}% return" is visibly unfinished and gets reported, while "% return" looks
 * deliberate and does not.
 */
export function fill(
  template: string,
  values: Record<string, string | number | null | undefined>,
): string {
  return template.replace(/\{(\w+)\}/g, (whole, key: string) => {
    const value = values[key];
    return value === undefined || value === null ? whole : String(value);
  });
}

/** The display settings. Fetched once per page load and shared by every caller. */
let configOnce: Promise<ModeConfig | null> | null = null;

function loadConfig(): Promise<ModeConfig | null> {
  configOnce ??= api<ModeConfig>('/games/originals/mode/config').catch(() => null);
  return configOnce;
}

/**
 * The player's mode and the settings needed to draw it.
 *
 * `refresh` is called after a bet settles, so the badge and the counter follow the bet
 * that just moved them rather than waiting for a reload.
 */
export function useGameMode(signedIn: boolean) {
  const [config, setConfig] = useState<ModeConfig | null>(null);
  const [state, setState] = useState<ModeState | null>(null);

  useEffect(() => {
    let live = true;
    void loadConfig().then((loaded) => {
      if (live) setConfig(loaded);
    });
    return () => {
      live = false;
    };
  }, []);

  const refresh = useCallback(() => {
    if (!signedIn) {
      setState(null);
      return;
    }
    void api<ModeState>('/games/originals/mode')
      .then(setState)
      .catch(() => setState(null));
  }, [signedIn]);

  useEffect(refresh, [refresh]);

  /** Tells the server a popup was shown, so a "once" rule can honour it. */
  const markPopupSeen = useCallback((which: 'hard' | 'warning') => {
    void api(`/games/originals/mode/popup-seen/${which}`, { method: 'POST' }).catch(() => {
      // A preference that could not be recorded means the popup may appear again. That
      // is the harmless direction to fail in.
    });
  }, []);

  return { config, state, refresh, markPopupSeen };
}

/** The return a game pays in a mode, as a percentage, straight from the server. */
export function rtpPercent(config: ModeConfig | null, game: string, mode: Mode): number | null {
  return config?.games[game]?.rtpPercent[mode] ?? null;
}

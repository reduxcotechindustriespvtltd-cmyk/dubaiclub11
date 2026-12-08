'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { fill, type ModeConfig } from '@/lib/use-game-mode';

/**
 * The published difficulty table.
 *
 * Generated from the same configuration the bets are settled against, so it cannot drift
 * from what the games actually pay: change a return in `.env`, restart the API, and this
 * table says the new figure without anybody editing it.
 *
 * Games that difficulty does not touch are listed too, saying so. A table that silently
 * omitted them would leave a player to guess whether the omission meant "unchanged" or
 * "not written down yet".
 */

/** What each game is called on screen, in the order the lobby lists them. */
const GAME_NAMES: Record<string, string> = {
  dice: 'Dice',
  limbo: 'Limbo',
  mines: 'Mines',
  plinko: 'Plinko',
  keno: 'Keno',
  tower: 'Dragon Tower',
  fortune: 'Fortune Wheel',
  roulette: 'Palm Roulette',
  slots: 'Slots',
  lucky7: 'Lucky 7 Up-Down',
  andar_bahar: 'Andar Bahar',
  dragon_tiger: 'Dragon Tiger',
  hilo: 'Hi-Lo',
  coinflip: 'Coin Flip',
  jhandi_munda: 'Jhandi Munda',
  crash: 'Skyward (Crash)',
};

/** What hard mode changes about each game besides the return, in plain words. */
const HARD_CHANGES: Record<string, (hard: Record<string, unknown>) => string> = {
  dice: (h) => `win chance capped at ${h.diceMaxChance}%`,
  limbo: (h) => `smallest target ${h.limboMinTarget}×`,
  mines: (h) => `at least ${h.minesMinMines} mines`,
  plinko: (h) => `${String(h.plinkoRisk).toLowerCase()}-risk board`,
  keno: (h) => `${String(h.kenoRisk).toLowerCase()}-risk table`,
  tower: (h) => `${String(h.towerDifficulty).toLowerCase()} tower — fewer safe tiles`,
  fortune: (h) => `${String(h.fortuneRisk).toLowerCase()}-risk wheel`,
  hilo: (h) => `win chance capped at ${h.hiloMaxChance}%`,
  coinflip: (h) => `streak of at least ${h.coinflipMinStreak}`,
  roulette: () => 'reduced payouts; the wheel is unchanged',
  slots: () => 'paytable rescaled; the reels are unchanged',
  lucky7: () => 'reduced payouts',
  andar_bahar: () => 'reduced payouts',
  dragon_tiger: () => 'reduced payouts',
  jhandi_munda: () => 'reduced payouts',
  crash: () => 'reduced payouts; the crash point is unchanged',
};

export function DifficultyTable() {
  const [config, setConfig] = useState<ModeConfig | null>(null);

  useEffect(() => {
    void api<ModeConfig>('/games/originals/mode/config')
      .then(setConfig)
      .catch(() => setConfig(null));
  }, []);

  if (!config) return null;

  const games = Object.keys(config.games).filter((game) => GAME_NAMES[game]);

  return (
    <section className="card space-y-3 p-4">
      <h2 className="text-[17px] font-extrabold">{config.texts.fairnessHeading}</h2>

      <p className="text-[13px] leading-relaxed text-ink-muted">
        {fill(config.texts.fairnessBody, {
          trigger: config.triggerBets,
          mode: config.badge.text.HARD,
        })}
      </p>

      <dl className="grid grid-cols-2 gap-2 text-[13px]">
        <dt className="text-ink-muted">Switches after</dt>
        <dd className="text-right font-semibold tabular">{config.triggerBets} settled bets</dd>
        <dt className="text-ink-muted">Counter resets</dt>
        <dd className="text-right font-semibold">{RESET_WORDS[config.reset] ?? config.reset}</dd>
      </dl>

      <div className="overflow-x-auto">
        <table className="w-full text-[13px]">
          <thead>
            <tr className="text-left text-[11px] uppercase tracking-wider text-ink-muted">
              <th className="pb-1 font-semibold">Game</th>
              <th className="pb-1 text-right font-semibold">{config.badge.text.NORMAL}</th>
              <th className="pb-1 text-right font-semibold">{config.badge.text.HARD}</th>
              <th className="pb-1 pl-3 font-semibold">What changes</th>
            </tr>
          </thead>
          <tbody>
            {games.map((game) => {
              const entry = config.games[game];
              const applies = config.enabled && entry.enabled;
              return (
                <tr key={game} className="border-t border-line">
                  <td className="py-1.5 font-semibold">{GAME_NAMES[game]}</td>
                  <td className="py-1.5 text-right tabular">{entry.rtpPercent.NORMAL}%</td>
                  <td className="py-1.5 text-right tabular">
                    {applies ? `${entry.rtpPercent.HARD}%` : '—'}
                  </td>
                  <td className="py-1.5 pl-3 text-[12px] text-ink-muted">
                    {applies
                      ? (HARD_CHANGES[game]?.(config.hard) ?? 'reduced payouts')
                      : 'always normal'}
                  </td>
                </tr>
              );
            })}

            {/* Named rather than omitted: a reader should not have to work out whether a
                missing row means "unchanged" or "we forgot". */}
            <tr className="border-t border-line">
              <td className="py-1.5 font-semibold">Colour prediction</td>
              <td className="py-1.5 text-right tabular">—</td>
              <td className="py-1.5 text-right tabular">—</td>
              <td className="py-1.5 pl-3 text-[12px] text-ink-muted">always normal — see below</td>
            </tr>
          </tbody>
        </table>
      </div>

      <p className="text-[12px] leading-relaxed text-ink-muted">
        <b className="text-ink">Colour prediction is always Normal mode</b>, for everybody, whatever
        mode you are in elsewhere. Each colour round publishes one payout table before betting opens
        and every player in that round is paid from it, so there is no honest way to pay two players
        in the same round at different rates.
      </p>

      <p className="text-[12px] leading-relaxed text-ink-muted">
        Skyward works the other way round: the crash point is drawn from a hash chain fixed before
        anyone bets and is the same for everyone, so difficulty never moves it. Only what a cash-out
        pays changes, and the rate is recorded on your bet the moment you place it — crossing into{' '}
        {config.badge.text.HARD} mid-round does not reprice a bet already in the air.
      </p>
    </section>
  );
}

const RESET_WORDS: Record<string, string> = {
  never: 'never',
  daily: 'every day at midnight',
  per_session: 'each new session',
};

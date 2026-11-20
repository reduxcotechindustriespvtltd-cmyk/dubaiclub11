import {
  CRASH_SURVIVAL,
  DICE_HOUSE_EDGE,
  KENO_RTP,
  LIMBO_RTP,
  MINES_RTP,
  PLINKO_RTP,
} from '@gamezone/game-math';

/**
 * The games this server runs itself.
 *
 * For any of these the catalogue reports the return its maths pays and ignores whatever
 * a row happens to store, so a listing can never advertise odds the game does not give.
 * Colour is in the set but absent from the table below on purpose: its return depends on
 * which bet is placed, so a single figure for the game would be wrong for most of them,
 * and the honest answer is none.
 */
export const OWN_GAME_SLUGS = new Set([
  'colour-30s',
  'colour-1m',
  'colour-3m',
  'colour-5m',
  'skyward',
  'dice',
  'mines',
  'limbo',
  'plinko',
  'keno',
]);

export const OWN_GAME_RTP: Record<string, number> = {
  skyward: CRASH_SURVIVAL * 100,
  dice: (1 - DICE_HOUSE_EDGE) * 100,
  limbo: LIMBO_RTP * 100,
  mines: MINES_RTP * 100,
  plinko: PLINKO_RTP * 100,
  keno: KENO_RTP * 100,
};

/** The lobby sections a vendor or a game may be filed under. */
export const CATALOGUE_SECTIONS = [
  'lottery',
  'crash',
  'originals',
  'slot',
  'video',
  'chess',
  'fish',
  'sport',
];

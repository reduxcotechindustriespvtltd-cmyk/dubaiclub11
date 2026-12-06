import {
  SLOT_MACHINES,
  ANDAR_BAHAR_RTP,
  CRASH_SURVIVAL,
  DICE_HOUSE_EDGE,
  DRAGON_TIGER_RTP,
  FORTUNE_RTP,
  KENO_RTP,
  LIMBO_RTP,
  LUCKY7_RTP,
  MINES_RTP,
  PLINKO_RTP,
  ROULETTE_RTP,
  TOWER_RTP,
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
  'tower',
  'fortune',
  'roulette',
  'andar-bahar',
  'dragon-tiger',
  'lucky7',
  // Every slot cabinet, so the set cannot fall behind the machines that exist.
  ...SLOT_MACHINES.map((machine) => machine.id),
]);

export const OWN_GAME_RTP: Record<string, number> = {
  skyward: CRASH_SURVIVAL * 100,
  dice: (1 - DICE_HOUSE_EDGE) * 100,
  limbo: LIMBO_RTP * 100,
  mines: MINES_RTP * 100,
  plinko: PLINKO_RTP * 100,
  keno: KENO_RTP * 100,
  tower: TOWER_RTP * 100,
  fortune: FORTUNE_RTP * 100,
  roulette: ROULETTE_RTP * 100,
  'andar-bahar': ANDAR_BAHAR_RTP * 100,
  'dragon-tiger': DRAGON_TIGER_RTP * 100,
  lucky7: LUCKY7_RTP * 100,
  // Taken from the rounded paytable each machine actually pays against, not from the
  // figure it was configured for, so a listing cannot advertise a return it will not pay.
  ...Object.fromEntries(
    SLOT_MACHINES.map((machine) => [machine.id, machine.actualRtp * 100] as const),
  ),
};

/** The lobby sections a vendor or a game may be filed under. */
export const CATALOGUE_SECTIONS = [
  'lottery',
  'crash',
  'originals',
  'slot',
  'video',
  'table',
  'chess',
  'fish',
  'sport',
];

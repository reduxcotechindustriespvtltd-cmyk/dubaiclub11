import { ColourMode } from '@prisma/client';
import type { ColourMode as MathMode } from '@gamezone/game-math';

/** The database enum and the game-math slug are two spellings of the same thing. */
export const MODE_TO_SLUG: Record<ColourMode, MathMode> = {
  M30S: '30s',
  M1: '1m',
  M3: '3m',
  M5: '5m',
};

export const SLUG_TO_MODE: Record<MathMode, ColourMode> = {
  '30s': 'M30S',
  '1m': 'M1',
  '3m': 'M3',
  '5m': 'M5',
};

export const ALL_MODES: ColourMode[] = ['M30S', 'M1', 'M3', 'M5'];

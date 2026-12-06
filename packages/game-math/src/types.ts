/** Shared value types for the game maths. All money-like values are integer Rupees. */

export type ColourMode = '30s' | '1m' | '3m' | '5m';

export type ColourBetKind = 'COLOUR' | 'NUMBER' | 'SIZE';

export type ColourPick =
  | 'GREEN'
  | 'RED'
  | 'VIOLET'
  | 'BIG'
  | 'SMALL'
  | '0'
  | '1'
  | '2'
  | '3'
  | '4'
  | '5'
  | '6'
  | '7'
  | '8'
  | '9';

export type Colour = 'GREEN' | 'RED' | 'VIOLET';
export type Size = 'BIG' | 'SMALL';

export interface ColourResult {
  digit: number;
  colours: Colour[];
  size: Size;
}

export type OriginalGame =
  | 'DICE'
  | 'MINES'
  | 'LIMBO'
  | 'PLINKO'
  | 'KENO'
  | 'TOWER'
  | 'FORTUNE'
  | 'ROULETTE'
  | 'ANDAR_BAHAR'
  | 'DRAGON_TIGER'
  | 'LUCKY7'
  | 'SLOT'
  | 'HILO'
  | 'COINFLIP'
  | 'JHANDI_MUNDA';

export interface SeedTriple {
  serverSeed: string;
  clientSeed: string;
  nonce: number;
}

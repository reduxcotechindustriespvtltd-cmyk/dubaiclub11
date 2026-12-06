import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

class BetBase {
  @Matches(/^\d{1,18}$/, { message: 'Amount must be a whole number of Rupees' })
  amount!: string;
}

export class DiceBetDto extends BetBase {
  @IsNumber()
  @Min(0.01)
  @Max(99.98)
  target!: number;

  @IsIn(['OVER', 'UNDER'])
  direction!: 'OVER' | 'UNDER';
}

export class LimboBetDto extends BetBase {
  @IsNumber()
  @Min(1.01)
  @Max(1_000_000)
  target!: number;
}

export class PlinkoBetDto extends BetBase {
  @IsInt()
  @Min(8)
  @Max(16)
  rows!: number;

  @IsIn(['LOW', 'MEDIUM', 'HIGH'])
  risk!: 'LOW' | 'MEDIUM' | 'HIGH';
}

export class KenoBetDto extends BetBase {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(10)
  @IsInt({ each: true })
  @Min(1, { each: true })
  @Max(40, { each: true })
  @Type(() => Number)
  picks!: number[];

  @IsIn(['LOW', 'CLASSIC', 'MEDIUM', 'HIGH'])
  risk!: 'LOW' | 'CLASSIC' | 'MEDIUM' | 'HIGH';
}

export class MinesBetDto extends BetBase {
  @IsInt()
  @Min(1)
  @Max(24)
  mines!: number;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(24)
  @IsInt({ each: true })
  @Min(0, { each: true })
  @Max(24, { each: true })
  @Type(() => Number)
  tiles!: number[];
}

export class ClientSeedDto {
  @IsOptional()
  @IsString()
  @MaxLength(64)
  clientSeed?: string;
}

export class TowerBetDto extends BetBase {
  @IsIn(['EASY', 'MEDIUM', 'HARD', 'EXPERT', 'MASTER'])
  difficulty!: 'EASY' | 'MEDIUM' | 'HARD' | 'EXPERT' | 'MASTER';

  /** One tile per row, from the bottom of the tower up. */
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(9)
  @IsInt({ each: true })
  @Min(0, { each: true })
  @Max(3, { each: true })
  @Type(() => Number)
  path!: number[];
}

export class FortuneBetDto extends BetBase {
  @IsIn([10, 20, 30, 40, 50])
  @Type(() => Number)
  segments!: number;

  @IsIn(['LOW', 'MEDIUM', 'HIGH'])
  risk!: 'LOW' | 'MEDIUM' | 'HIGH';
}

/** One chip on the roulette table. The round's stake is the chips added together. */
export class RouletteChipDto {
  @IsIn(['STRAIGHT', 'RED', 'BLACK', 'ODD', 'EVEN', 'LOW', 'HIGH', 'DOZEN', 'COLUMN'])
  type!: 'STRAIGHT' | 'RED' | 'BLACK' | 'ODD' | 'EVEN' | 'LOW' | 'HIGH' | 'DOZEN' | 'COLUMN';

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(36)
  @Type(() => Number)
  selection?: number;

  @Matches(/^\d{1,18}$/, { message: 'Amount must be a whole number of Rupees' })
  amount!: string;
}

export class RouletteBetDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(12)
  @ValidateNested({ each: true })
  @Type(() => RouletteChipDto)
  bets!: RouletteChipDto[];
}

export class AndarBaharBetDto extends BetBase {
  @IsIn(['ANDAR', 'BAHAR'])
  side!: 'ANDAR' | 'BAHAR';
}

export class DragonTigerBetDto extends BetBase {
  @IsIn(['DRAGON', 'TIGER', 'TIE'])
  pick!: 'DRAGON' | 'TIGER' | 'TIE';
}

export class Lucky7BetDto extends BetBase {
  @IsIn(['DOWN', 'SEVEN', 'UP'])
  pick!: 'DOWN' | 'SEVEN' | 'UP';
}

/**
 * A slot takes nothing but a stake: one spin covers every line on the machine. Shared by
 * all four cabinets — which one a spin runs on is decided by the route, not the body.
 */
export class SlotBetDto extends BetBase {}

export class HiloBetDto extends BetBase {
  @IsIn(['HIGHER', 'LOWER', 'SAME'])
  pick!: 'HIGHER' | 'LOWER' | 'SAME';
}

export class CoinflipBetDto extends BetBase {
  @IsIn(['HEADS', 'TAILS'])
  call!: 'HEADS' | 'TAILS';

  /** How many flips in a row have to land on the called side. */
  @IsInt()
  @Min(1)
  @Max(12)
  @Type(() => Number)
  streak!: number;
}

export class JhandiBetDto extends BetBase {
  @IsIn(['HEART', 'DIAMOND', 'CLUB', 'SPADE', 'FLAG', 'FACE'])
  symbol!: 'HEART' | 'DIAMOND' | 'CLUB' | 'SPADE' | 'FLAG' | 'FACE';
}

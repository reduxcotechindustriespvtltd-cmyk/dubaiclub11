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
} from 'class-validator';

class BetBase {
  @Matches(/^\d{1,18}$/, { message: 'Amount must be a whole number of coins' })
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

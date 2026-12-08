import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
  Min,
  Max,
} from 'class-validator';

/** A player's statement that they have paid. Validated again in the service. */
export class ClaimDepositDto {
  @Type(() => Number)
  @IsInt({ message: 'Enter the amount in whole Rupees' })
  @Min(250)
  @Max(1_00_00_000)
  amount!: number;

  /** NPCI issues a twelve-digit reference for a UPI transfer. */
  @IsString()
  @Matches(/^\d{12}$/, { message: 'A UPI reference is 12 digits' })
  utr!: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  orderId?: string;
}

export class DeclineDepositDto {
  /**
   * Shown to the player, so it has to say something. Five characters is the shortest
   * thing that can carry a reason; "no" cannot.
   */
  @IsString()
  @MinLength(5)
  @MaxLength(300)
  reason!: string;
}

export class ReviewDepositsDto {
  @ArrayNotEmpty()
  // Bounded so one request cannot ask for an unbounded run of transactions.
  @ArrayMaxSize(200)
  @IsString({ each: true })
  ids!: string[];

  @IsIn(['approve', 'decline'])
  action!: 'approve' | 'decline';

  /** Required when declining; ignored when approving. */
  @IsOptional()
  @IsString()
  @MinLength(5)
  @MaxLength(300)
  reason?: string;
}

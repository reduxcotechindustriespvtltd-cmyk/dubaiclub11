import { IsNumber, IsOptional, IsString, Matches, Max, Min } from 'class-validator';

export class PlaceCrashBetDto {
  @IsString()
  period!: string;

  @Matches(/^\d{1,18}$/, { message: 'Amount must be a whole number of Rupees' })
  amount!: string;

  /** Optional target. The server still stamps the actual cash-out by its own clock. */
  @IsOptional()
  @IsNumber()
  @Min(1.01)
  @Max(1_000_000)
  autoCashOut?: number;
}

export class CashOutDto {
  @IsString()
  period!: string;
}

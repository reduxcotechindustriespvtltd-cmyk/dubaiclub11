import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsEmail,
  IsIn,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class AdminLoginDto {
  @IsEmail()
  email!: string;

  @IsString()
  @MaxLength(128)
  password!: string;

  @IsOptional()
  @IsString()
  @Matches(/^\d{6}$/)
  totpCode?: string;
}

export class TotpCodeDto {
  @IsString()
  @Matches(/^\d{6}$/)
  code!: string;
}

export class BlockUserDto {
  @IsBoolean()
  blocked!: boolean;

  /** Recorded on the account and in the audit log; shown to support, not to the player. */
  @IsString()
  @MinLength(5)
  @MaxLength(500)
  reason!: string;
}

export class AdjustCoinsDto {
  /** Signed. Negative takes coins back. */
  @Matches(/^-?\d{1,18}$/, { message: 'Amount must be a whole number of coins' })
  amount!: string;

  @IsString()
  @MinLength(10, { message: 'Explain the adjustment in at least 10 characters' })
  @MaxLength(500)
  reason!: string;
}

export class UpdateGameDto {
  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @IsOptional()
  @IsInt()
  displayOrder?: number;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  category?: string;

  @IsOptional()
  @Matches(/^\d{1,18}$/)
  minBet?: string;

  @IsOptional()
  @Matches(/^\d{1,18}$/)
  maxBet?: string;
}

export class SetConfigDto {
  @IsString()
  @MaxLength(40)
  game!: string;

  @IsString()
  @MaxLength(40)
  key!: string;

  @IsObject()
  value!: Record<string, unknown>;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  note?: string;
}

export class SetEconomyDto {
  @IsIn([
    'signupBonus',
    'dailyReward',
    'faucetAmount',
    'faucetBalanceThreshold',
    'faucetIntervalMinutes',
    'referralReward',
    'referredSignupBonus',
  ])
  key!: string;

  @IsString()
  @Matches(/^\d{1,18}$/)
  value!: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  note?: string;
}

export class BannerDto {
  @IsString()
  @MaxLength(120)
  title!: string;

  @IsString()
  @MaxLength(2048)
  imageUrl!: string;

  @IsOptional()
  @IsString()
  @MaxLength(2048)
  linkUrl?: string;

  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @IsOptional()
  @IsInt()
  displayOrder?: number;
}

export class AnnouncementDto {
  @IsString()
  @MaxLength(120)
  title!: string;

  @IsString()
  @MaxLength(4000)
  body!: string;

  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @IsOptional()
  @IsBoolean()
  pinned?: boolean;
}

export class PageDto {
  @IsString()
  @MaxLength(60)
  slug!: string;

  @IsString()
  @MaxLength(120)
  title!: string;

  @IsString()
  @MaxLength(40_000)
  body!: string;

  @IsOptional()
  @IsBoolean()
  published?: boolean;
}

export class PushCampaignDto {
  @IsString()
  @MaxLength(80)
  title!: string;

  @IsString()
  @MaxLength(300)
  body!: string;

  @IsOptional()
  @IsString()
  @MaxLength(2048)
  linkUrl?: string;

  /** Omit to send to every player. */
  @IsOptional()
  @IsString()
  userId?: string;

  @IsOptional()
  @IsBoolean()
  push?: boolean;
}

export class DateRangeDto {
  @IsOptional()
  @IsString()
  from?: string;

  @IsOptional()
  @IsString()
  to?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  take?: number;
}

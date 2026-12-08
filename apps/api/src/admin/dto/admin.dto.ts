import { Type } from 'class-transformer';
import { registerDecorator, type ValidationOptions } from 'class-validator';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEmail,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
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

  /**
   * How long the block lasts, in hours. Absent means permanent.
   *
   * Capped at a year: past that it is a permanent block written as a number, and saying
   * so outright is clearer than a date somebody has to work out.
   */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(8760)
  hours?: number;

  /** Recorded on the account and in the audit log; shown to support, not to the player. */
  @IsString()
  @MinLength(5)
  @MaxLength(500)
  reason!: string;
}

export class AdjustRupeesDto {
  /** Signed. Negative takes Rupees back. */
  @Matches(/^-?\d{1,18}$/, { message: 'Amount must be a whole number of Rupees' })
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

/**
 * A JSON object or array.
 *
 * `@IsObject()` was here, and it refuses arrays — class-validator treats an array as
 * not-an-object. That made the one setting which is a list, the invite wheel's
 * segments, impossible to save through this route even though the service reads it
 * back as an array and the documentation calls it configurable.
 */
function IsJsonValue(options?: ValidationOptions) {
  return function register(target: object, propertyName: string): void {
    registerDecorator({
      name: 'isJsonValue',
      target: target.constructor,
      propertyName,
      options: { message: `${propertyName} must be a JSON object or array`, ...options },
      validator: { validate: (value: unknown) => typeof value === 'object' && value !== null },
    });
  };
}

export class SetConfigDto {
  @IsString()
  @MaxLength(40)
  game!: string;

  @IsString()
  @MaxLength(40)
  key!: string;

  @IsJsonValue()
  value!: Record<string, unknown> | unknown[];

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
    'withdrawalsOpen',
    'withdrawalEtaMinHours',
    'withdrawalEtaMaxHours',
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

export class VendorDto {
  @IsString()
  @Matches(/^[A-Za-z0-9_-]{2,32}$/, { message: 'Code may be letters, numbers, _ and -' })
  code!: string;

  @IsString()
  @Length(1, 64)
  name!: string;

  @IsString()
  @Length(1, 32)
  section!: string;

  @IsOptional()
  @IsString()
  @MaxLength(512)
  logoUrl?: string;

  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @IsOptional()
  @IsBoolean()
  maintenance?: boolean;

  @IsOptional()
  @IsInt()
  displayOrder?: number;
}

export class CatalogueGameDto {
  @IsString()
  @Matches(/^[a-z0-9-]{2,48}$/, { message: 'Slug may be lower-case letters, numbers and -' })
  slug!: string;

  @IsString()
  @Length(1, 64)
  name!: string;

  @IsString()
  @Length(1, 32)
  category!: string;

  @IsOptional()
  @IsString()
  @Length(1, 32)
  section?: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  vendorCode?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  gameCode?: string;

  @IsOptional()
  @IsString()
  @MaxLength(512)
  thumbnailUrl?: string;

  @IsOptional()
  @IsString()
  @MaxLength(512)
  thumbnailUrl2?: string;

  @IsOptional()
  @Matches(/^\d{1,18}$/)
  minBet?: string;

  @IsOptional()
  @Matches(/^\d{1,18}$/)
  maxBet?: string;

  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @IsOptional()
  @IsBoolean()
  maintenance?: boolean;

  @IsOptional()
  @IsBoolean()
  popular?: boolean;

  @IsOptional()
  @IsInt()
  displayOrder?: number;

  /** Only for a game supplied by somebody else; ours answer from their own maths. */
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  publishedRtp?: number;
}

export class ReorderGamesDto {
  @IsArray()
  @ArrayMaxSize(200)
  @IsString({ each: true })
  slugs!: string[];
}

export class InviteAdminDto {
  @IsEmail()
  email!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(80)
  name!: string;

  /**
   * OWNER is deliberately invitable. Somebody has to be able to hand over, and a
   * rule against it only pushes the job into the database.
   */
  @IsIn(['VIEWER', 'SUPPORT', 'OPERATOR', 'OWNER'])
  role!: 'VIEWER' | 'SUPPORT' | 'OPERATOR' | 'OWNER';
}

export class SetAdminRoleDto {
  @IsIn(['VIEWER', 'SUPPORT', 'OPERATOR', 'OWNER'])
  role!: 'VIEWER' | 'SUPPORT' | 'OPERATOR' | 'OWNER';

  @IsString()
  @MinLength(5)
  @MaxLength(500)
  reason!: string;
}

/** Every team action that is not a creation has to say why. */
export class AdminReasonDto {
  @IsString()
  @MinLength(5)
  @MaxLength(500)
  reason!: string;
}

export class SetAdminDisabledDto extends AdminReasonDto {
  @IsBoolean()
  disabled!: boolean;
}

export class ChangeAdminPasswordDto {
  @IsString()
  @MaxLength(128)
  currentPassword!: string;

  /**
   * Long rather than fiddly. A 12-character minimum with no composition rules beats
   * eight characters that must contain a symbol, and these accounts carry a second
   * factor regardless.
   */
  @IsString()
  @MinLength(12)
  @MaxLength(128)
  newPassword!: string;
}

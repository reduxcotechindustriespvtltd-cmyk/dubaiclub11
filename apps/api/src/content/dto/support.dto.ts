import { IsEmail, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class SupportTicketDto {
  @IsOptional()
  @IsEmail()
  email?: string;

  @IsString()
  @MinLength(3)
  @MaxLength(120)
  subject!: string;

  @IsString()
  @MinLength(10)
  @MaxLength(4000)
  body!: string;
}

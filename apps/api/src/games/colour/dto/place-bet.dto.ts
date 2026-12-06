import { IsIn, IsString, Matches } from 'class-validator';

const PICKS = [
  'GREEN',
  'RED',
  'VIOLET',
  'BIG',
  'SMALL',
  '0',
  '1',
  '2',
  '3',
  '4',
  '5',
  '6',
  '7',
  '8',
  '9',
];

export class PlaceColourBetDto {
  @IsString()
  @Matches(/^\d{8}(30S|01M|03M|05M)\d{4}$/, { message: 'Malformed round id' })
  period!: string;

  @IsIn(PICKS)
  pick!: string;

  /** A decimal string so a large coin amount survives JSON without becoming a float. */
  @Matches(/^\d{1,18}$/, { message: 'Amount must be a whole number of Rupees' })
  amount!: string;
}

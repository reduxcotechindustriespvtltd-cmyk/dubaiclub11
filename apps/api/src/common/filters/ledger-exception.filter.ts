import { ArgumentsHost, BadRequestException, Catch, ExceptionFilter } from '@nestjs/common';
import { Response } from 'express';
import {
  InsufficientBalanceError,
  LedgerUserNotFoundError,
  MissingAdjustmentReasonError,
} from '../../wallet/ledger.types';

/**
 * Turns ledger errors into honest HTTP responses. A rejected bet says the balance is too
 * low and reports the real balance; it never invents a different reason.
 */
@Catch(InsufficientBalanceError, LedgerUserNotFoundError, MissingAdjustmentReasonError)
export class LedgerExceptionFilter implements ExceptionFilter {
  catch(error: Error, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();

    if (error instanceof InsufficientBalanceError) {
      response.status(400).json({
        statusCode: 400,
        error: 'INSUFFICIENT_BALANCE',
        message: 'Not enough Rupees for that bet',
        balance: error.balance.toString(),
      });
      return;
    }

    if (error instanceof LedgerUserNotFoundError) {
      response.status(404).json({ statusCode: 404, message: 'User not found' });
      return;
    }

    const bad = new BadRequestException(error.message).getResponse();
    response.status(400).json(bad);
  }
}

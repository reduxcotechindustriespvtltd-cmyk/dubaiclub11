import { LedgerType, Prisma } from '@prisma/client';

/** The Prisma client as seen inside an interactive transaction. */
export type TransactionClient = Prisma.TransactionClient;

export interface ApplyLedgerInput {
  userId: string;
  /** Signed. Negative takes Rupees (a stake), positive gives them. */
  delta: bigint;
  type: LedgerType;
  /**
   * Replaying the same key is a no-op that returns the original entry. Every caller must
   * supply one derived from the thing being paid for, e.g. `win:<betId>` or
   * `daily:<userId>:<yyyymmdd>`, so a retry can never pay twice.
   */
  idempotencyKey: string;
  ref?: string;
  /** Required for ADMIN_ADJUST. */
  reason?: string;
  createdById?: string;
}

export class InsufficientBalanceError extends Error {
  constructor(
    readonly userId: string,
    readonly balance: bigint,
    readonly delta: bigint,
  ) {
    super('Not enough Rupees');
    this.name = 'InsufficientBalanceError';
  }
}

export class LedgerUserNotFoundError extends Error {
  constructor(readonly userId: string) {
    super('User not found');
    this.name = 'LedgerUserNotFoundError';
  }
}

export class MissingAdjustmentReasonError extends Error {
  constructor() {
    super('An admin adjustment requires a reason');
    this.name = 'MissingAdjustmentReasonError';
  }
}

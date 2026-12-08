-- Deposit claims: a player's statement that they have paid, pending confirmation.
--
-- Nothing in this table credits anything by itself. A row records what somebody says
-- they sent and the bank reference for it; the Rupees move only when an operator who can
-- see the bank account approves it, and then only through the ledger.
--
-- Two new ledger kinds come with it. Money arriving from outside has to be separable
-- from goodwill and from promotions in any report, so a deposit is neither an adjustment
-- nor a bonus — it is its own kind, and the cashback paid on top of it is another.

ALTER TYPE "LedgerType" ADD VALUE 'DEPOSIT';
ALTER TYPE "LedgerType" ADD VALUE 'CASHBACK';

CREATE TYPE "DepositStatus" AS ENUM ('PENDING', 'APPROVED', 'DECLINED');

CREATE TABLE "DepositClaim" (
    "id"         TEXT NOT NULL,
    "userId"     TEXT NOT NULL,
    "amount"     BIGINT NOT NULL,
    "utr"        TEXT NOT NULL,
    "orderId"    TEXT,
    "status"     "DepositStatus" NOT NULL DEFAULT 'PENDING',
    "cashback"   BIGINT,
    "reason"     TEXT,
    "reviewedAt" TIMESTAMP(3),
    "reviewedBy" TEXT,
    "createdAt"  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DepositClaim_pkey" PRIMARY KEY ("id")
);

-- One claim per bank reference. This is the guard against the same transfer being
-- submitted twice — by the same player retrying, or by a second player who has somehow
-- learned the reference. The database refuses the duplicate rather than leaving it to be
-- noticed in review.
CREATE UNIQUE INDEX "DepositClaim_utr_key" ON "DepositClaim"("utr");

-- The review queue reads pending-by-date; a player reads their own by date.
CREATE INDEX "DepositClaim_status_createdAt_idx" ON "DepositClaim"("status", "createdAt");
CREATE INDEX "DepositClaim_userId_createdAt_idx" ON "DepositClaim"("userId", "createdAt");

ALTER TABLE "DepositClaim"
  ADD CONSTRAINT "DepositClaim_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

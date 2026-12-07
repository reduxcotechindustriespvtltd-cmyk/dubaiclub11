-- Where a spin came from.
--
-- Every spin recorded before this one was earned by a referral — it was the only way to
-- get one — so the default backfills existing rows correctly and nobody's entitlement
-- moves. A free daily spin must not consume a referral spin, which is the whole reason
-- the two are told apart rather than counted together.

CREATE TYPE "WheelSpinSource" AS ENUM ('REFERRAL', 'DAILY');

ALTER TABLE "WheelSpin"
  ADD COLUMN "source" "WheelSpinSource" NOT NULL DEFAULT 'REFERRAL';

CREATE INDEX "WheelSpin_userId_source_createdAt_idx"
  ON "WheelSpin"("userId", "source", "createdAt");

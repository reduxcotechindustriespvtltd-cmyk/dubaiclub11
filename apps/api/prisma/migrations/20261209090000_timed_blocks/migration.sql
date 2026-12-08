-- When a temporary block lifts.
--
-- Null on a permanent block, which is how the two are told apart. An expired block reads
-- as no block at all, so nothing has to run on a schedule to free an account — a worker
-- being down can never leave somebody locked out past their time.
--
-- Existing blocks have no expiry and stay permanent, which is what they were.
ALTER TABLE "User" ADD COLUMN "blockedUntil" TIMESTAMP(3);

-- Support lists accounts whose block is about to lift, and the alerts screen filters by it.
CREATE INDEX "User_blockedUntil_idx" ON "User"("blockedUntil");

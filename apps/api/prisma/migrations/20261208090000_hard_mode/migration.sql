-- Difficulty modes.
--
-- Everything here is additive and defaulted, so existing rows keep working untouched:
-- every player already placed their bets under the only difficulty that existed, and
-- NORMAL is what that was. Nobody's counter jumps and no settled bet changes meaning.
--
-- `rtp` and `modeParams` are nullable rather than defaulted on purpose. A bet placed
-- before this migration was not priced against a recorded return, and inventing one for
-- it would be a number nobody can check. Null reads as "not recorded", which is true.

CREATE TYPE "GameMode" AS ENUM ('NORMAL', 'HARD');

-- Per player: how many settled bets, which mode they are in, and when the counter was
-- last cleared. Only ever counts up; nothing here reads a balance or a profit.
ALTER TABLE "User"
  ADD COLUMN "settledBets" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "gameMode"    "GameMode" NOT NULL DEFAULT 'NORMAL',
  ADD COLUMN "modeResetAt" TIMESTAMP(3),
  -- When each difficulty popup was last shown. Display bookkeeping only: nothing here
  -- feeds the mode, the return or a payout, so turning the popup off changes nothing
  -- about what a bet pays.
  ADD COLUMN "hardPopupSeenAt" TIMESTAMP(3),
  ADD COLUMN "hardWarningSeenAt" TIMESTAMP(3);

-- Per bet: the difficulty it was settled under, the return it was priced at, and any
-- parameter the mode forced. Written once, read back by /verify, so a replay reproduces
-- the result even after the configured returns are changed.
ALTER TABLE "OriginalsBet"
  ADD COLUMN "mode"       "GameMode" NOT NULL DEFAULT 'NORMAL',
  ADD COLUMN "rtp"        DOUBLE PRECISION,
  ADD COLUMN "modeParams" JSONB;

-- Reporting splits revenue by difficulty, which means filtering a game's bets by mode
-- over a date range.
CREATE INDEX "OriginalsBet_mode_createdAt_idx" ON "OriginalsBet"("mode", "createdAt");

-- Crash bets carry the same record, stamped when the bet is placed rather than when the
-- round settles. A round is shared and its crash point is never per-player; what a
-- cash-out pays is, and this is the rate it is paid at.
ALTER TABLE "CrashBet"
  ADD COLUMN "mode" "GameMode" NOT NULL DEFAULT 'NORMAL',
  ADD COLUMN "rtp"  DOUBLE PRECISION;

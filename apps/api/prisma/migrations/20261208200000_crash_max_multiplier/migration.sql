-- The ceiling a crash round may reach, recorded per round.
--
-- Stored rather than looked up at verification time. The cap can be changed, and a round
-- already played has to stay checkable against the figure that actually governed it —
-- the same reason a bet records the return it was settled at.
--
-- Null on existing rows, and read as "no ceiling": every round played before this ran
-- under the uncapped draw, and claiming otherwise would make their recorded crash points
-- disagree with a replay.
ALTER TABLE "CrashRound" ADD COLUMN "maxMultiplier" DOUBLE PRECISION;

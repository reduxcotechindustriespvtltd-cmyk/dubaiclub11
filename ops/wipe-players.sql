-- Removes every player and everything that hangs off one.
--
-- Run once, by hand. Not a migration: migrations describe the shape of the database
-- and run on every deploy; this empties it of people.
--
-- One statement does it. Every relation to "User" is ON DELETE CASCADE, so the bets,
-- ledger entries, deposit claims, seed pairs, wheel spins and refresh tokens go with
-- the accounts that made them, and the dashboard — which counts those rows rather
-- than storing a total — reads zero afterwards with nothing else to reset.
--
-- Deliberately untouched:
--   Round, CrashRound, CrashChain, CrashChainCheckpoint
--     Engine state, not player data. The crash chain is a hash chain committed in
--     advance; deleting from it would break the fairness proof for every round it
--     still covers, and the colour rounds include ones currently open for betting.
--   GameConfig        the ₹250 bet limits and the economy settings live here
--   GameCatalogEntry, GameVendor, Banner, Page, Mission   the site itself
--   AdminUser         the logins, including their static codes
--   AuditLog          what operators did, which outlives who it was done to

\echo '=== before ==='
SELECT (SELECT count(*) FROM "User") AS players,
       (SELECT count(*) FROM "Bet") + (SELECT count(*) FROM "CrashBet")
         + (SELECT count(*) FROM "OriginalsBet") AS bets,
       (SELECT count(*) FROM "LedgerEntry") AS ledger,
       (SELECT count(*) FROM "DepositClaim") AS deposits;

BEGIN;
DELETE FROM "User";
COMMIT;

\echo '=== after ==='
SELECT (SELECT count(*) FROM "User") AS players,
       (SELECT count(*) FROM "Bet") + (SELECT count(*) FROM "CrashBet")
         + (SELECT count(*) FROM "OriginalsBet") AS bets,
       (SELECT count(*) FROM "LedgerEntry") AS ledger,
       (SELECT count(*) FROM "DepositClaim") AS deposits,
       (SELECT count(*) FROM "AdminUser") AS admins,
       (SELECT count(*) FROM "GameConfig") AS settings;

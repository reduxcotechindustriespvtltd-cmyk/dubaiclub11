-- Removes the three test players and the unused owner login.
--
-- Run once, by hand, against production. Not a migration: migrations describe the
-- shape of the database and run on every deploy, and this deletes somebody's rows.
--
-- Every relation to "User" is ON DELETE CASCADE, so one statement takes each test
-- player's bets, ledger entries, seeds, missions and deposit claims with them. That
-- is the point — the dashboard counts those rows, and leaving them would leave the
-- figures they inflate.
--
-- Deliberately not touched: hitesh, yash, 8109941592 and 8109941595. They may be
-- real people, and a deleted player does not come back.

\echo '=== before ==='
SELECT (SELECT count(*) FROM "User") AS users,
       (SELECT count(*) FROM "OriginalsBet") AS bets,
       (SELECT count(*) FROM "LedgerEntry") AS ledger,
       (SELECT count(*) FROM "AdminUser") AS admins;

BEGIN;

DELETE FROM "User" WHERE username IN ('testing1', 'testing2', 'testing3');

-- An owner account nobody has ever signed in to is the most valuable thing here to
-- steal and the least missed when it goes.
DELETE FROM "AdminUser" WHERE email = 'client@hisdomain.com';

COMMIT;

\echo '=== after ==='
SELECT (SELECT count(*) FROM "User") AS users,
       (SELECT count(*) FROM "OriginalsBet") AS bets,
       (SELECT count(*) FROM "LedgerEntry") AS ledger,
       (SELECT count(*) FROM "AdminUser") AS admins;

\echo '=== who is left ==='
SELECT username, balance, status FROM "User" ORDER BY "createdAt";
SELECT email, role FROM "AdminUser" ORDER BY email;

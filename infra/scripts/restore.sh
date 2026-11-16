#!/bin/sh
# Restores a dump into a database. Defaults to a scratch database so the restore can be
# rehearsed without touching production — an untested backup is a guess, not a backup.
#
#   ./restore.sh /backups/gamezone-20261116T030000Z.dump                # into gamezone_restore_test
#   ./restore.sh /backups/gamezone-...dump gamezone --i-mean-it         # over production
set -eu

DUMP="${1:?Usage: restore.sh <dump> [target-db] [--i-mean-it]}"
TARGET="${2:-gamezone_restore_test}"
CONFIRM="${3:-}"

if [ ! -f "$DUMP" ]; then
  echo "No such dump: $DUMP" >&2
  exit 1
fi

if [ "$TARGET" = "$POSTGRES_DB" ] && [ "$CONFIRM" != "--i-mean-it" ]; then
  echo "Refusing to overwrite the live database ${TARGET} without --i-mean-it" >&2
  exit 1
fi

export PGPASSWORD="$POSTGRES_PASSWORD"
HOST="${POSTGRES_HOST:-postgres}"

echo "[restore] recreating ${TARGET}"
psql --host="$HOST" --username="$POSTGRES_USER" --dbname=postgres \
  -c "DROP DATABASE IF EXISTS \"${TARGET}\";" \
  -c "CREATE DATABASE \"${TARGET}\";"

echo "[restore] restoring ${DUMP}"
pg_restore --host="$HOST" --username="$POSTGRES_USER" --dbname="$TARGET" \
  --no-owner --no-privileges "$DUMP"

echo "[restore] verifying"
psql --host="$HOST" --username="$POSTGRES_USER" --dbname="$TARGET" -t -A <<'SQL'
SELECT 'users: '        || count(*) FROM "User";
SELECT 'ledger rows: '  || count(*) FROM "LedgerEntry";
SELECT 'rounds: '       || count(*) FROM "Round";
-- The invariant that matters most: does every cached balance still match its ledger?
SELECT 'balance mismatches: ' || count(*) FROM (
  SELECT u.id FROM "User" u
  LEFT JOIN "LedgerEntry" l ON l."userId" = u.id
  GROUP BY u.id, u.balance
  HAVING u.balance <> COALESCE(SUM(l.amount), 0)
) AS bad;
SQL

echo "[restore] done into ${TARGET}"

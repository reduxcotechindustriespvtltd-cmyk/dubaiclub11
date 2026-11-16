#!/bin/sh
# One PostgreSQL backup. Custom format so a single table can be restored without the rest.
set -eu

BACKUP_DIR="${BACKUP_DIR:-/backups}"
RETAIN_DAYS="${BACKUP_RETAIN_DAYS:-14}"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
TARGET="${BACKUP_DIR}/gamezone-${STAMP}.dump"

mkdir -p "$BACKUP_DIR"

echo "[backup] dumping to ${TARGET}"
PGPASSWORD="$POSTGRES_PASSWORD" pg_dump \
  --host="${POSTGRES_HOST:-postgres}" \
  --username="$POSTGRES_USER" \
  --dbname="$POSTGRES_DB" \
  --format=custom \
  --compress=9 \
  --file="$TARGET"

# A dump that cannot be listed is not a backup. Verify before counting it as one.
if ! PGPASSWORD="$POSTGRES_PASSWORD" pg_restore --list "$TARGET" > /dev/null 2>&1; then
  echo "[backup] FAILED: ${TARGET} is not readable by pg_restore" >&2
  rm -f "$TARGET"
  exit 1
fi

SIZE="$(du -h "$TARGET" | cut -f1)"
echo "[backup] ok ${TARGET} (${SIZE})"

echo "[backup] pruning dumps older than ${RETAIN_DAYS} days"
find "$BACKUP_DIR" -name 'gamezone-*.dump' -mtime "+${RETAIN_DAYS}" -delete

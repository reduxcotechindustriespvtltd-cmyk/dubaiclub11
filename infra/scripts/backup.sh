#!/bin/sh
# One backup: the database, plus the uploaded artwork that lives beside it on disk.
# Custom format so a single table can be restored without the rest.
set -eu

BACKUP_DIR="${BACKUP_DIR:-/backups}"
UPLOAD_DIR="${BACKUP_UPLOAD_DIR:-/uploads}"
RETAIN_DAYS="${BACKUP_RETAIN_DAYS:-14}"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
TARGET="${BACKUP_DIR}/gamezone-${STAMP}.dump"
UPLOADS_TARGET="${BACKUP_DIR}/gamezone-uploads-${STAMP}.tar.gz"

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

# The database stores artwork as a path; the bytes are on the volume. A dump restored
# without them gives every game a broken image, so the two are taken together.
if [ -d "$UPLOAD_DIR" ]; then
  echo "[backup] archiving uploads to ${UPLOADS_TARGET}"
  tar -czf "$UPLOADS_TARGET" -C "$UPLOAD_DIR" .
  if ! tar -tzf "$UPLOADS_TARGET" > /dev/null 2>&1; then
    echo "[backup] FAILED: ${UPLOADS_TARGET} is not readable by tar" >&2
    rm -f "$UPLOADS_TARGET"
    exit 1
  fi
  echo "[backup] ok ${UPLOADS_TARGET} ($(du -h "$UPLOADS_TARGET" | cut -f1))"
else
  echo "[backup] no uploads directory at ${UPLOAD_DIR}; skipping artwork" >&2
fi

echo "[backup] pruning backups older than ${RETAIN_DAYS} days"
find "$BACKUP_DIR" -name 'gamezone-*.dump' -mtime "+${RETAIN_DAYS}" -delete
find "$BACKUP_DIR" -name 'gamezone-uploads-*.tar.gz' -mtime "+${RETAIN_DAYS}" -delete

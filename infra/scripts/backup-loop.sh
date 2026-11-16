#!/bin/sh
# Runs a backup every BACKUP_INTERVAL_HOURS. Deliberately a loop rather than cron: the
# container logs each run where `docker compose logs backup` will show it.
set -eu
INTERVAL_HOURS="${BACKUP_INTERVAL_HOURS:-24}"

echo "[backup] starting, every ${INTERVAL_HOURS}h"
while true; do
  /scripts/backup.sh || echo "[backup] run failed; will retry next cycle" >&2
  sleep "$((INTERVAL_HOURS * 3600))"
done

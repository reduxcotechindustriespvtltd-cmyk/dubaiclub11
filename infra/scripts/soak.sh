#!/bin/sh
# 24-hour soak. Plays every mode and crash continuously and reconciles as it goes, so the
# thing being tested is whether anything drifts over a long run — not whether it works once.
#
#   ./soak.sh                       # 24 hours
#   SOAK_HOURS=1 ./soak.sh          # shorter rehearsal
#
# Exits non-zero the moment an invariant breaks, so CI or a watching operator sees it.
set -eu

API="${API_URL:-http://localhost:4000/api}"
HOURS="${SOAK_HOURS:-24}"
INTERVAL="${SOAK_INTERVAL_SECONDS:-60}"
LOG="${SOAK_LOG:-./soak.log}"

DEADLINE=$(( $(date +%s) + HOURS * 3600 ))
CHECKS=0
FAILURES=0

log() { echo "[$(date -u +%H:%M:%S)] $*" | tee -a "$LOG"; }

log "soak starting for ${HOURS}h against ${API}"

# One player, created once, betting throughout.
USERNAME="soak$(date +%s)"
TOKEN=$(curl -s -X POST "$API/auth/register" -H 'Content-Type: application/json' \
  -d "{\"username\":\"$USERNAME\",\"password\":\"soak-password-1\",\"acceptedTerms\":true,\"confirmedAge\":true}" \
  | sed -n 's/.*"accessToken":"\([^"]*\)".*/\1/p')

if [ -z "$TOKEN" ]; then
  log "FAILED: could not register a soak player (is THROTTLE_DISABLED=true set?)"
  exit 1
fi

while [ "$(date +%s)" -lt "$DEADLINE" ]; do
  CHECKS=$((CHECKS + 1))

  # Every colour mode must have a round whose clock is current.
  for MODE in 30s 1m 3m 5m; do
    ROUND=$(curl -s "$API/games/colour/$MODE/current")
    case "$ROUND" in
      *'"period"'*) : ;;
      *) log "FAILED: $MODE has no current round: $ROUND"; FAILURES=$((FAILURES + 1)) ;;
    esac
  done

  # Crash must be cycling, not stuck.
  CRASH=$(curl -s "$API/games/crash/current")
  case "$CRASH" in
    *'"status"'*) : ;;
    *) log "FAILED: crash has no current round"; FAILURES=$((FAILURES + 1)) ;;
  esac

  # Place a small bet so settlement keeps being exercised.
  PERIOD=$(curl -s "$API/games/colour/1m/current" | sed -n 's/.*"period":"\([^"]*\)".*/\1/p')
  curl -s -o /dev/null -X POST "$API/games/colour/1m/bet" \
    -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
    -d "{\"period\":\"$PERIOD\",\"pick\":\"BIG\",\"amount\":\"10\"}" || true

  # The invariant: every balance equals the sum of its ledger. A soak that ends with a
  # drifted balance has found exactly the bug this run exists to find.
  MISMATCHES=$(docker exec gamezone-postgres-1 psql -U gamezone -d gamezone -t -A -c \
    'SELECT count(*) FROM (SELECT u.id FROM "User" u LEFT JOIN "LedgerEntry" l ON l."userId" = u.id GROUP BY u.id, u.balance HAVING u.balance <> COALESCE(SUM(l.amount), 0)) x' 2>/dev/null || echo "?")

  if [ "$MISMATCHES" != "0" ]; then
    log "FAILED: ${MISMATCHES} balance(s) disagree with the ledger"
    FAILURES=$((FAILURES + 1))
    exit 1
  fi

  # Unsettled rounds whose end time has long passed mean the scheduler has stalled.
  STALE=$(docker exec gamezone-postgres-1 psql -U gamezone -d gamezone -t -A -c \
    "SELECT count(*) FROM \"Round\" WHERE status <> 'SETTLED' AND \"endsAt\" < now() - interval '2 minutes'" 2>/dev/null || echo "?")

  if [ "$STALE" != "0" ]; then
    log "FAILED: ${STALE} round(s) ended more than two minutes ago and are still unsettled"
    FAILURES=$((FAILURES + 1))
    exit 1
  fi

  # Log the first few immediately so an operator can see it is alive, then every tenth.
  if [ "$CHECKS" -le 3 ] || [ $((CHECKS % 10)) -eq 0 ]; then
    log "check ${CHECKS}: all modes live, ledger consistent, no stale rounds"
  fi
  sleep "$INTERVAL"
done

log "soak finished: ${CHECKS} checks, ${FAILURES} failures"
[ "$FAILURES" -eq 0 ] || exit 1

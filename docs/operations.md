# Running GameZone

## What runs where

| Service | Port | Notes |
| --- | --- | --- |
| `api` | 4000 | NestJS. REST + Socket.IO. **Exactly one instance may set `RUN_SCHEDULER=true`.** |
| `web` | 3000 | Player site |
| `admin` | 3001 | Admin panel |
| `postgres` | 5432 | Everything durable |
| `valkey` | 6379 | Cache and job queue |
| `caddy` | 80/443 | TLS and routing, behind Cloudflare |
| `backup` | — | Dumps Postgres on a loop |

## The scheduler

`RUN_SCHEDULER=true` is what drives the colour round clock and the crash loop. If it runs
in two processes, both will try to open and settle the same rounds. Settlement is
idempotent so nobody gets paid twice, but you will see duplicate work and confusing logs.

If the API is ever scaled horizontally, the extra replicas **must** set
`RUN_SCHEDULER=false`.

A scheduler that has stopped shows up as rounds whose `endsAt` has passed while
`status <> 'SETTLED'`. The soak script checks exactly that, and it is the right thing to
alert on:

```sql
SELECT count(*) FROM "Round"
WHERE status <> 'SETTLED' AND "endsAt" < now() - interval '2 minutes';
```

Restarting the API fixes it: on boot the scheduler settles everything the clock has passed
before opening the current round.

## Deploying

```bash
cd infra
docker compose -f docker-compose.prod.yml up -d --build
docker compose -f docker-compose.prod.yml exec api npx prisma migrate deploy
```

Migrations are never run automatically on boot. A migration that fails halfway through
container startup leaves a crash-looping service and a half-migrated database; running it
as a deliberate step means you see the error and the old version is still up.

## First admin account

```bash
docker compose -f docker-compose.prod.yml exec api \
  node prisma/create-admin.js owner@client.example "Owner" OWNER
```

The script ships compiled: ts-node is a dev dependency and is not in the runtime
image. `node prisma/seed.js` reloads the games, pages and missions the same way.

The password is printed once. Two-factor enrolment happens on first sign-in and cannot be
skipped — the account can reach nothing else until a TOTP app is enrolled.

## Backups

The `backup` service dumps every `BACKUP_INTERVAL_HOURS` (default 24) into the `backups`
volume and keeps `BACKUP_RETAIN_DAYS` (default 14). Each dump is verified with
`pg_restore --list` before it counts; a dump that cannot be read is deleted and the run
fails loudly rather than leaving a file that looks like a backup.

**Rehearse the restore quarterly.** It restores into a scratch database by default:

```bash
docker compose -f docker-compose.prod.yml exec backup \
  sh /scripts/restore.sh /backups/gamezone-20261116T030000Z.dump
```

It prints row counts and, most importantly, the number of balances that disagree with
their ledger. That number must be zero.

Restoring over production needs `--i-mean-it` as the third argument. The guard is there
because the two commands differ by one word.

## The ledger invariant

Everything else can be rebuilt. This cannot:

```sql
SELECT u.id, u.balance, COALESCE(SUM(l.amount), 0) AS ledger_sum
FROM "User" u
LEFT JOIN "LedgerEntry" l ON l."userId" = u.id
GROUP BY u.id, u.balance
HAVING u.balance <> COALESCE(SUM(l.amount), 0);
```

A nightly job runs this and records mismatches in `LedgerCheck`, which the admin dashboard
surfaces. **It reports; it never corrects.** A mismatch means something wrote a balance
outside `LedgerService.apply`, and overwriting the evidence destroys the only trail back to
the cause. Investigate first; correct with an `ADMIN_ADJUST` entry and a reason.

## Monitoring

```bash
docker compose -f infra/docker-compose.monitoring.yml up -d
```

- **GlitchTip** on :8000 — Sentry-compatible, so the DSN works if you later move to hosted Sentry.
- **Uptime Kuma** on :3002 — point it at `/api/health`, the site root and the admin login.

Worth alerting on, beyond "is it up":

| Signal | Why |
| --- | --- |
| Unresolved `LedgerCheck` rows | A balance is wrong |
| Unsettled rounds past `endsAt` | The scheduler has stalled |
| `CrashChain.cursor` approaching 0 | The crash chain is running out; generate a new one |
| Failed admin logins | Someone is guessing |

## Rate limiting

`THROTTLE_DISABLED=true` turns off rate limiting for load and end-to-end runs. It is
**ignored when `NODE_ENV=production`**, and the API logs an error if it finds it set there.
Do not rely on that as a safety net; do not set it in production.

## Load and soak

```bash
k6 run infra/k6/colour-sockets.js     # 1,000 concurrent socket watchers
k6 run infra/k6/api-load.js           # bet throughput
./infra/scripts/soak.sh               # 24 hours; SOAK_HOURS=1 for a rehearsal
```

The soak exits non-zero the moment a balance drifts or a round goes stale, so it can run
unattended.

## Secrets

All in environment variables, none in the repository. `.env.example` lists every one.

| Secret | Rotating it |
| --- | --- |
| `JWT_ACCESS_SECRET` | Signs out every player on next access-token refresh |
| `JWT_REFRESH_SECRET` | Reserved; refresh tokens are random and stored hashed |
| `ADMIN_JWT_SECRET` | Signs out every admin. Separate from the player secret on purpose |
| `CRASH_PUBLIC_SALT` | **Invalidates the published crash chain.** Only change it together with a new chain, and republish the terminal hash |
| `FIREBASE_SERVICE_ACCOUNT` | Push stops until replaced; the API reports `configured: false` rather than pretending to send |

The Android signing keystore is the client's and is not in this repository. Losing it means
the app can never be updated on Play under the same package name.

## Uploaded artwork

Banner and game artwork an operator uploads is written to `UPLOAD_DIR` (by default
`apps/api/uploads`) and served from `/uploads`. The names are random and never reused, so
the path is cached for a year.

Two things follow from that:

- **It is state.** Back the directory up with the database, or mount it on a volume that
  is. Losing it does not break the site — a missing image is a broken tile, not an error —
  but the artwork is gone.
- **It is served cross-origin.** The player site and the API are different hosts in
  production, so uploads carry `Cross-Origin-Resource-Policy: cross-origin`. That relaxation
  applies to `/uploads` alone; everything the API answers keeps the stricter default.

Uploads are limited to 3 MB and to PNG, JPEG, WebP and GIF, decided by reading the first
bytes of the file rather than by trusting its name or the content type the browser sent.

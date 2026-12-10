# dubaiClub11

A free-to-play social gaming platform: a player website (Next.js PWA), an Android WebView
shell, and an admin panel, all on one NestJS + Prisma + PostgreSQL backend.

**Rupees are monetary value, and can be purchased, withdrawn or exchanged
for money or prizes.** There is no deposit, withdrawal, payment or player-to-player transfer
anywhere in this codebase, by design. See [CLAUDE.md](./CLAUDE.md) for the full rules that
govern the project.

## Layout

```
apps/api/        NestJS backend (REST + Socket.IO)
apps/web/        Player website (Next.js 14 App Router, PWA)
apps/admin/      Admin panel
apps/android/    Capacitor shell wrapping the deployed site
packages/game-math/  Pure, deterministic game logic + provably-fair functions
packages/shared/     Shared types, zod schemas, constants
infra/           docker-compose, nginx config, backup scripts
docs/            Fairness reference and operations notes
```

## Getting started

```bash
pnpm install
cp .env.example .env            # fill in the secrets
docker compose -f infra/docker-compose.yml up -d
pnpm --filter @gamezone/shared build
pnpm --filter @gamezone/game-math build
pnpm --filter @gamezone/api exec prisma migrate deploy
pnpm --filter @gamezone/api exec ts-node --compiler-options '{"module":"commonjs"}' prisma/seed.ts
pnpm dev
```

The API listens on `:4000`, the website on `:3000`.

`RUN_SCHEDULER=true` must be set on **exactly one** API process. It drives the colour round
clock; every other replica serves requests only.

## Tests

```bash
pnpm --filter @gamezone/game-math test -- --coverage   # 100% enforced by vitest config
pnpm --filter @gamezone/api test:e2e                   # ledger + rounds, against Postgres
pnpm sim                                               # RTP simulation, 1M rounds per bet
pnpm sim -- --rounds 7000000                           # release gate
```

The ledger integration tests need the test database:

```bash
docker exec gamezone-postgres-1 psql -U gamezone -d postgres -c "CREATE DATABASE gamezone_test"
DATABASE_URL="postgresql://gamezone:gamezone@localhost:5433/gamezone_test?schema=public" \
  pnpm --filter @gamezone/api exec prisma migrate deploy
```

## Documentation

| Document | What it covers |
| --- | --- |
| [docs/handover.md](./docs/handover.md) | Start here: layout, decisions, pre-launch checklist, known gaps |
| [docs/operations.md](./docs/operations.md) | Deploying, the scheduler, backups, monitoring, secrets |
| [docs/fairness.md](./docs/fairness.md) | Every algorithm behind a published fairness claim |
| [CLAUDE.md](./CLAUDE.md) | The rules that govern the product |

## The two invariants

Most of the design follows from these:

1. **A balance is never authored directly.** Every coin movement is an append-only
   `LedgerEntry`, written through `LedgerService.apply`, which locks the user row, refuses
   anything that would go below zero, and treats a repeated idempotency key as a no-op.
   `User.balance` is a cache; a nightly job re-derives it from the ledger and reports drift
   rather than silently correcting it.
2. **A result is never authored either.** Rounds store a commitment before play and the
   reveal after, so anyone can recompute any result. See [docs/fairness.md](./docs/fairness.md).
# dubaiclub11
# dubaiclub11

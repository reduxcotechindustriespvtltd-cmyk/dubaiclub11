# GameZone — Free-to-Play Coin Gaming Platform

Player website (Next.js PWA) + Android WebView APK (Capacitor) + Admin panel, all on one
NestJS/Prisma/PostgreSQL backend.

## HARD RULES (never break, even if asked later)

1. **No real money in or out.** No deposit, top-up, QR, UPI, bank, card, crypto, payment-gateway
   or "add funds" flow. No withdrawal, payout, cash-out, redemption, prize shop, voucher or
   gift-card flow.
2. **Coins have no cash value.** Coins cannot be bought, sold, transferred between players,
   gifted, or converted into money, crypto or goods. No player-to-player transfer endpoint may exist.
3. **Coins come only from:** signup bonus, daily reward, hourly faucet, missions/achievements,
   referral rewards (coins only), and game winnings.
4. **Fair games.** Every result comes from the documented provably-fair algorithm. No code path may
   let an admin or the system choose, override or influence an individual player's or round's
   result, or change odds based on a player's balance, history or bets.
5. **No fake states.** Never show fabricated errors, fake "processing" states, or artificially
   capped/frozen balances. Balance always equals the sum of the player's ledger entries.
6. **Every coin movement is a ledger entry.** No direct balance edits anywhere.
7. No "hidden", "debug" or "for later" payment or payout code. If a payment-related task appears,
   stop and ask the human.

Required notice in footer, signup screen and Terms:
> Coins are virtual, have no monetary value and cannot be purchased, withdrawn or exchanged for
> money or prizes.

## Repo layout

```
apps/api/        NestJS backend (REST + Socket.IO)
apps/web/        Player website (Next.js 14 App Router, PWA)
apps/admin/      Admin panel (Next.js + Refine + Ant Design)
apps/android/    Capacitor 6 shell wrapping the deployed website
packages/game-math/  Pure deterministic game logic + provably-fair functions (100% unit tested)
packages/shared/     Shared types, zod schemas, constants
infra/           docker-compose, Dockerfiles, nginx config, backup scripts
```

## Stack

NestJS 10 · Prisma 5 · PostgreSQL 16 · Valkey (Redis-compatible) · BullMQ · Socket.IO ·
Next.js 14 + Tailwind · Refine + Ant Design · Capacitor 6 · FCM · JWT (access + httpOnly refresh
cookie) + bcrypt · class-validator (api) / zod (front) · Vitest + Supertest + Playwright + k6 ·
Docker Compose on one VPS behind Cloudflare.

## Coin ledger rules

1. Coins are integer `BigInt`. Never floats.
2. `apply(tx, userId, delta, type, idempotencyKey, ref)` is the ONLY way a balance changes:
   inside a DB transaction, `SELECT ... FOR UPDATE` the user row, reject if the result would go
   below 0, update the cached balance, insert the ledger entry. A repeated idempotency key returns
   the original entry.
3. Ledger rows are never updated or deleted. Corrections are new `ADMIN_ADJUST` entries with a
   required reason, written to the audit log.
4. A nightly job verifies `user.balance == SUM(ledger.amount)` for every user and reports
   mismatches to the admin dashboard.

Default economy (configurable in admin): signup 1,000 · daily 200 · hourly faucet 50 when balance
< 100 · bet limits 10–10,000.

## Games

All maths lives in `packages/game-math` as pure functions, 100% unit-tested, with `pnpm sim`
running 1,000,000+ rounds per game and printing measured RTP (must be within ±0.5% of configured).

- **Colour prediction** — modes 30s/1m/3m/5m. Commit-reveal: publish `seedHash = SHA256(seed)` at
  round open, publish `seed` at the end. `result = unbiasedDigit(HMAC_SHA256(seed, period))`,
  0–9 via rejection sampling over successive 32-bit chunks.
  Mapping: 0 = red+violet; 5 = green+violet; 1,3,7,9 = green; 2,4,6,8 = red; 0–4 small; 5–9 big.
  Payouts (configurable, prospective only): green 2× (1.5× on 5), red 2× (1.5× on 0),
  violet 4.5×, exact number 9×, big/small 1.96×.
- **Crash** — own name and artwork, never "Aviator" or any brand. Reverse hash chain of 10,000,000
  hashes, terminal hash published; crash point from the hash with a published ~1% instant-crash
  house edge. 6s betting window, server-timestamped cash-outs, auto-cash-out.
- **Originals** (Dice, Mines, Limbo, Plinko, Keno) — `HMAC_SHA256(serverSeed, clientSeed:nonce:cursor)`.
  Players see the hashed server seed, set their client seed, and rotate seeds (revealing the old
  server seed). RTP 97–99%, configurable globally, never per player.
- **Table and card games** — same seed/nonce scheme as the originals, each multiplier derived
  from the exact chance of the bet rather than hand-written:
  - *Dragon Tower* — climb rows of tiles with hidden eggs; difficulty sets the row shape and
    the tower's height, every level pays `RTP / p^level`.
  - *Fortune Wheel* — 10–50 segments at three risk levels; the table is generated and scaled
    to the configured RTP, and `fortuneRtp` reports what the rounded table really pays.
  - *Palm Roulette* — single-zero, up to 12 chips on one spin, 36/37 on every bet.
  - *Andar Bahar* and *Dragon Tiger* — dealt from a deck the player's seeds shuffled.
  - *Lucky 7 Up-Down* — two dice, bet under/over/exactly seven.
  - *Desert Gold* — 5×3 slot on 10 fixed lines; reel strips and paytable published, RTP 96%.
- **Verification page** — public, recomputes any result in the browser using `packages/game-math`.

## Admin panel

Separate login with mandatory TOTP 2FA. Every write goes to `AuditLog` (who, what, before/after,
when, IP). Game management may change global limits/multipliers and enable/disable games — **never
per-player or per-round result controls**. Coin adjustments require a reason and create
`ADMIN_ADJUST` ledger entries.

## How to work

1. Build `packages/game-math` and the coin ledger first, with tests, before any UI.
2. Commit after each working feature with clear messages; keep `main` deployable.
3. After each milestone, run all tests + the RTP simulation and summarise done / next.
4. Ask the human when something is unclear. Never invent payment, payout or result-control features.

## Milestones

| Dates | Deliverable |
| --- | --- |
| 16–17 Nov | Monorepo, Docker, CI, Prisma schema, auth, coin ledger with tests, staging deploy |
| 18–20 Nov | Colour prediction engine (all modes), Socket.IO, player game UI, verification page |
| 21–22 Nov | Crash + originals, lobby, wallet, profile |
| 23–24 Nov | Admin panel, missions/referrals, content, notifications |
| 25 Nov | Website + admin feature-complete on staging; full test pass |
| 26–29 Nov | Capacitor APK, push, polish, load/soak tests, signed APK |
| 30 Nov | Production deploy, backups, monitoring, handover docs |

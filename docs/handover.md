# Handover

## What this is

A free-to-play coin gaming platform: a player website, an Android shell around it, and an
admin panel, on one NestJS + PostgreSQL backend.

**Coins are virtual, have no monetary value, and cannot be purchased, withdrawn or
exchanged for money or prizes.** There is no deposit, withdrawal, payment or
player-to-player transfer anywhere in the codebase. That is a design constraint, not a
feature that was left out — see the hard rules in `CLAUDE.md`.

## Where things are

```
apps/api/        NestJS backend
apps/web/        Player website (Next.js, PWA)
apps/admin/      Admin panel (Next.js + Ant Design)
apps/android/    Capacitor shell
packages/game-math/  All game logic and fairness functions, 100% unit tested
packages/shared/     Types, schemas, constants shared across apps
e2e/             Playwright suite
infra/           Docker, Caddy, backups, k6, soak
docs/            This, operations.md, fairness.md
```

## The two things to understand first

**1. A balance is never written directly.** Every coin movement is an append-only
`LedgerEntry` written through `LedgerService.apply`, which locks the user row, refuses
anything that would go below zero, and treats a repeated idempotency key as a no-op.
`User.balance` is a cache that a nightly job re-derives and checks. If you are ever tempted
to `UPDATE "User" SET balance = …`, that is the bug.

**2. A result is never written either.** Colour rounds publish `SHA256(seed)` before
betting opens and the seed afterwards. Crash rounds come from a hash chain whose terminal
hash is published before the first round. Single-player games use the player's client seed,
a hashed server seed and a nonce. No code path anywhere takes a player id and influences an
outcome. `docs/fairness.md` is the reference.

## Test suites

| Suite | Command | Covers |
| --- | --- | --- |
| Game maths | `pnpm --filter @gamezone/game-math test -- --coverage` | 96 tests, 100% coverage enforced |
| API integration | `pnpm --filter @gamezone/api test:e2e` | 96 tests against real Postgres |
| End to end | `cd e2e && pnpm test` | 26 specs on a Pixel 5 profile |
| RTP simulation | `pnpm sim -- --rounds 7000000` | 26 bets within ±0.5% |
| Load | `k6 run infra/k6/colour-sockets.js` | 1,000 concurrent sockets |
| Soak | `./infra/scripts/soak.sh` | 24h, fails on any ledger drift |

## Decisions worth knowing about

**The crash formula was changed.** The widely copied `(100e − h)/(e − h)` carries a second,
unadvertised house edge that grows with the cash-out target — it measured 98.17% at 5×
against an advertised ~1% edge. We use a form where `P(crash ≥ m) = 1/m`, so the return is
100/101 at every target and the published figure is true for the players who cash out
highest. If someone compares our code to a public crash implementation, this is the
difference and it is deliberate.

**Keno risk curves are capped.** At the degenerate `alpha = 1` every hit count contributes
equally to the return, which produced a 139,863,987× top multiplier — unverifiable in any
realistic sample and a real liability on a maximum stake. Multipliers are capped at 5,000×
with the lost return redistributed, which keeps the table's RTP exact.

**Plinko and keno payout tables are generated, not hand-written.** They come from the
binomial and hypergeometric distributions, so the configured RTP holds exactly for every
row count, pick count and risk level. Changing the RTP is a config change, not a new table.

**Mission progress is derived, not counted.** Missions read what a player actually did
rather than maintaining counters that game code must remember to increment. A mission added
today immediately reflects play from yesterday, and no counter can drift.

**The player interface is one design system, not per-screen styling.** Colour, elevation,
radius, button and card treatments live in `apps/web/src/app/globals.css` and
`tailwind.config.ts`; screens compose `.card`, `.btn-primary`, `.chip` and the pieces in
`src/components/ui.tsx`. Each game owns a gradient and a mark in `src/components/game-art.tsx`
— inline SVG, a few hundred bytes, no extra request on a phone connection. Changing the look
of every game tile is a change to that one file.

**Game animations replay the server's result; they never invent one.** The plinko ball walks
the exact `path` the server returned, keno reveals the drawn numbers one at a time from the
response, and the crash curve is drawn from the same growth function the server uses. Nothing
on screen is decorative movement that happens to end in the right place, and no outcome is
decided in the browser.

**A crash bet's outcome is read back from the server.** The next round opens within a second
of one ending, so neither the socket event nor the round on screen still describes the bet
that was just played. The page polls the player's own bets until the one it placed is
settled. An auto cash-out is settled server-side at the end of the round, and before this
read-back existed a winning auto cash-out read as a loss until the player reloaded.

**Supplier games are integrated, but no supplier is connected.** `apps/api/src/providers`
holds the whole path: a `GameProvider` adapter interface, a session issued at launch, and
the wallet callback a supplier calls for balance, bet, win and rollback. Coins move
through the same `LedgerService.apply` as everything else, keyed by the supplier's own
reference — which is what makes a retried call safe, since suppliers retry on any network
hiccup. `DemoProvider` is a worked example and the one the tests drive; a real supplier is
a file like it plus `PROVIDER_<NAME>_SECRET` and `PROVIDER_<NAME>_LAUNCH_URL` in the
environment. With no credentials an adapter refuses to open its games rather than
half-working, which is the state the repository ships in.

A supplier decides its own results on its own servers, so those games are listed as
`fairness: 'vendor'` and the game screen says plainly that the round cannot be checked
with the player's GameZone seeds. Nothing in the catalogue claims otherwise, and the
published-return field is only ever a supplier's own figure: for a game we run, the API
answers from its maths and ignores the row.

**The admin panel does not use Refine**, which the brief offered as an option. The admin
endpoints are bespoke rather than CRUD resources — cursor pagination, versioned config
history, a ledger-health view — so a Refine data provider would have been an adapter that
mostly passed values through. Built on Next.js and Ant Design directly.

**Refresh tokens rotate with a 30-second grace window.** Without it, two tabs or a fast
navigation both present the same cookie and the second is rejected, signing the player out.
Re-presenting a token rotated longer ago is treated as genuine reuse and ends every session
for that account.

## Things to do before going live

- [ ] Replace every secret in `.env` — the committed examples are placeholders
- [ ] Point `CAP_SERVER_URL` at the production domain and rebuild the APK
- [ ] Create the Android keystore and keep it somewhere it cannot be lost
- [ ] Generate the Android launcher icon when `cap add android` first creates the native
      project — the web and PWA icons in `apps/web/public/icons` are the source artwork,
      and `node e2e/scripts/make-icons.mjs` regenerates them
- [ ] Add `google-services.json` from the client's Firebase project
- [ ] Set `FIREBASE_SERVICE_ACCOUNT` so push actually sends
- [ ] Create the first admin and complete TOTP enrolment
- [ ] Review the Terms and Privacy pages — the seeded copy is a placeholder and needs legal review
- [ ] Decide the crash game's final name and artwork (currently "Skyward")
- [ ] Point Uptime Kuma at the three public endpoints
- [ ] Decide whether to connect a game supplier at all. The integration is built and
      tested, but connecting a commercial supplier means a contract, their credentials,
      and — for real-money catalogues — a gambling licence this product deliberately
      does not need. A supplier offering a coins-only catalogue is the only kind that
      fits the hard rules in CLAUDE.md.
- [ ] Rehearse a restore and confirm the balance-mismatch count is zero

## Known gaps

- **Email OTP is modelled but not wired.** `EmailOtp` exists in the schema; there is no
  mail transport configured, so email verification and password reset by email are not
  live. Username and password sign-in works fully.
- **Avatar upload** stores a URL; there is no file upload endpoint.
- **The 24-hour soak has not been run end to end**, only rehearsed in short windows. Run it
  on staging before launch.
- **Android has not been tested on physical devices.** The shell builds and the behaviour
  checklist is in `apps/android/README.md`, but Android 9–15 device testing is outstanding.

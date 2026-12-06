# Provably fair — how every result is produced

This document is the reference for the fairness claims made on the site. Every algorithm
here lives in `packages/game-math` as a pure function, is unit tested at 100% coverage,
and is the same code the browser runs on the verification page.

The guarantee is specific, so it is worth stating plainly:

- **Nobody can choose a result.** Not an admin, not the system, not a support agent. There
  is no code path that takes a player id, a balance, or a bet history and influences an
  outcome. Results depend only on seeds that are committed to in advance.
- **Nobody can change a result after the fact.** Shared rounds publish a hash of their
  seed before betting opens; crash rounds come from a chain whose end is published before
  the first round is played.
- **What this does not claim.** The operator holds the server seed before a shared round
  resolves — that is inherent to commit-reveal. The commitment stops the result being
  *changed*; it does not stop it being *known*. Operational control of seed material is
  therefore part of the security story, not just the maths. See "Seed handling" below.

## Shared rounds (colour prediction)

Commit-reveal.

1. When a round opens, the server generates a random 32-byte `seed` and stores
   `seedHash = SHA256(seed)`. Only the hash is served by the API while the round is live
   (`ColourService.publicRound` is the only shape that leaves the service, and it withholds
   `seed` unless the round is `SETTLED`).
2. Betting closes 5 seconds before the round ends.
3. At the end the seed is published, and the result is

   ```
   digit = unbiasedDigit(HMAC_SHA256(seed, period))
   ```

   The digest is read as successive big-endian 32-bit chunks. A chunk is accepted only if
   it is below `floor(2^32 / 10) * 10 = 4,294,967,290`; otherwise it is discarded. This
   rejection sampling is what makes each digit exactly 1-in-10 likely — taking `chunk % 10`
   without it would make the digits 0–5 very slightly more common. If every chunk in a
   digest is rejected (probability about `(6/2^32)^8`), the period is re-hashed with an
   attempt counter appended.

4. `period` is the round id: `YYYYMMDD` + a 3-character mode code + the round's sequence
   within that UTC day, e.g. `2026111630S0042`. Rounds are clock-aligned, so the same
   period id always means the same wall-clock window on every server and client.

Mapping (fixed, not configurable):

| Digit | Colours | Size |
| --- | --- | --- |
| 0 | red + violet | small |
| 1, 3, 7, 9 | green | 1,3 small · 7,9 big |
| 2, 4, 6, 8 | red | 2,4 small · 6,8 big |
| 5 | green + violet | big |

Payout multipliers are configurable by an admin, but a change applies only to rounds that
open after it: the table in force is copied onto the round record at open time, so a round
already in play cannot have its payouts altered.

### Verifying a shared round

On `/verify`, paste the period and the published seed. The page recomputes
`SHA256(seed)` and compares it to the hash that was shown before betting, then recomputes
the digit. Both computations run in your browser using the same `packages/game-math`
code the server settles with.

## Crash

A reverse hash chain.

1. A secret seed is hashed N times to build a chain. Rounds consume it **backwards**, so
   hashing the round currently in play reproduces the hash of the round before it.
2. The terminal hash — `SHA256(first round to be played)` — is published before any round
   runs. Because each round's hash is fixed by that publication, no round can be swapped
   in later.
3. The crash point is derived from the round hash, salted with a public value so the
   operator cannot grind the chain for favourable outcomes:

   ```
   h    = HMAC_SHA256(salt, roundHash)
   if h mod 101 == 0  ->  crash at 1.00x        (the published house edge)
   otherwise          ->  crash = floor(100 * 2^52 / (2^52 - first52BitsOf(h))) / 100
   ```

   This gives `P(crash >= m) = 1/m` before the instant bust, so the return is **100/101 ≈
   99.01% at every cash-out target**.

   A note on a common variant: much published crash code uses `(100e - h)/(e - h)` for the
   second line. That subtraction adds a second, unadvertised house edge that grows with the
   target — our simulation measured 98.17% at a 5× auto-cash-out against an advertised ~1%
   edge. We use the form above so the published figure is true for the players who cash out
   highest, not just the ones who cash out early.

Every cash-out is decided by the server's own timestamp. Auto-cash-out is resolved the same
way as a manual one.

## Single-player games

Dice, Mines, Limbo, Plinko, Keno, Dragon Tower, Fortune Wheel, Palm Roulette, Andar Bahar,
Dragon Tiger, Lucky 7 Up-Down and Desert Gold.

Server seed / client seed / nonce.

```
bytes = HMAC_SHA256(serverSeed, `${clientSeed}:${nonce}:${cursor}`)
```

Each HMAC yields 32 bytes; the cursor advances when they run out. Groups of four bytes
become a float in `[0, 1)` as `b0/256 + b1/256² + b2/256³ + b3/256⁴`.

- You can see `SHA256(serverSeed)` at any time, and you can set your own client seed.
- Rotating your seeds reveals the old server seed, so you can go back and check every bet
  you made with it.
- The nonce increments per bet, so no two bets reuse a byte stream.
- Where a game needs a whole number rather than a float — a roulette pocket, a die face, a
  reel stop — `unbiasedInt` reads four bytes as a 32-bit value and rejects the short tail
  that modulo would otherwise favour, the same rejection sampling the colour digit uses.

### Games that are decided before you act

Mines and Dragon Tower both let a player choose where to step. In each case the board is
fixed by the seeds before the bet is placed and the whole set of choices is sent with the
bet, so nothing a player opens can move a mine or an egg. A dragon tower is also shorter
where the odds are longer (five rows at one safe tile in four, nine where three in four are
safe), so the top of a tower pays a figure the economy can honour rather than needing a cap
that would quietly pay less than the ladder shows.

### Return to player

RTP is a global setting per game. It is never varied per player — the functions that read
it take a game, not a user.

| Game | Default RTP | How the multiplier is derived |
| --- | --- | --- |
| Dice | 99% | `(100 - edge) / winChance` |
| Limbo | 99% | draw is `RTP / u`, so `P(result >= m) = RTP / m` |
| Mines | 99% | `RTP · C(25, k) / C(25 - mines, k)` — reciprocal survival chance |
| Plinko | 99% | binomial landing distribution, normalised to the target RTP |
| Keno | 99% | hypergeometric hit distribution, normalised to the target RTP |
| Dragon Tower | 99% | `RTP / p^rows`, for the row's safe chance `p` |
| Fortune Wheel | 99% | shape of the wheel scaled until the whole rim returns the RTP |
| Palm Roulette | 97.3% | `36/37` on every bet — one zero in thirty-seven pockets |
| Andar Bahar | 99% | `RTP / P(side)`, from the exact chance each side catches the joker |
| Dragon Tiger | 99% | `RTP / P(outcome)`, ties included rather than paid short |
| Lucky 7 Up-Down | 99% | `RTP / P(pick)` over the 36 two-dice totals |
| Desert Gold | 96% | paytable shape scaled until ten lines return the RTP |

Plinko, keno, the fortune wheel and the slot's paytable are **generated** from their
probability distributions rather than hand-written, so the configured RTP holds exactly for
every row count, pick count, wheel and risk level. Where a table has to be rounded to two
decimals, the code recomputes what the rounded table actually returns (`fortuneRtp`,
`slotRtp`) instead of reporting the target it was built from. Keno multipliers are capped (5,000×) with the lost return redistributed across the
uncapped outcomes, which bounds the maximum exposure on a single ticket without changing
the table's RTP.

Keno risk levels are deliberately kept below the degenerate `alpha = 1` case. At `alpha = 1`
every hit count would contribute equally to the return, which puts almost all of the RTP
into once-in-a-million outcomes — unverifiable in any realistic sample, and unpleasant to
play.

### Whole-coin rounding

Rupees are integers, so a payout is truncated down to a whole coin: a 98.76× multiplier on a
1,000-coin stake pays 987, not 987.6. Across a large sample this puts the measured return a
little below the configured one — the simulation shows keno, whose multipliers have the most
decimal places, running about 0.1–0.35% low for this reason. It is a real effect, not noise,
and it always favours the house by less than one coin per winning bet.

## Verifying the numbers yourself

```
pnpm sim                      # 1,000,000 rounds per bet
pnpm sim -- --rounds 7000000  # the release gate
```

The simulator plays each game through the same pure functions the server uses and prints
the measured return beside the configured one. Because payouts are high variance, a raw
average is not enough on its own: each row also reports three standard errors of the mean,
and a row only passes when the measured return is within ±0.5% **and** the sample is large
enough to resolve that tolerance. A row too noisy to judge is reported as INCONCLUSIVE with
the number of rounds it would need, rather than being quietly counted as a pass.

## Seed handling

- Round seeds and server seeds are generated with the platform CSPRNG (32 bytes).
- The crash chain's secret and the public salt live in environment variables, never in the
  repository. Rotating the salt invalidates the published chain, so it is only ever changed
  together with a new chain.
- A shared round's seed is readable in the database before the round settles. That is
  inherent to commit-reveal; the commitment is what prevents the result being changed.
  Database access should therefore be treated as sensitive, and admin accounts should not
  have direct production database access.

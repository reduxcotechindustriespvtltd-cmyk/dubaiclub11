# Scaling: what happens at a hundred thousand players

This is the runbook for running Dubai Club at a scale where nothing can be done once per
visitor. It says what was changed to make that possible, what each piece can actually
carry, and where the next wall is.

## The short version

The API is stateless and can be run many times over. Three things used to make that
untrue, and all three are fixed:

| Was | Now |
| --- | --- |
| Socket.IO broadcast reached only the sockets on the instance that sent it | Broadcasts travel through Valkey, so a round settled on one replica is delivered by all of them |
| Rate limits were counted in a map inside one process, so N replicas meant N times the limit | Counted in Valkey with one atomic script, so a limit is a limit however many replicas there are |
| The lobby, leaderboard and rules were rebuilt from Postgres on every request | Cached read-through with single-flight, and marked cacheable at the edge |

Everything else — bets, the ledger, settlement — was already instance-independent: the
only shared state is Postgres, and every balance change takes a row lock inside one
transaction.

## Running more than one API

```sh
docker compose -f infra/docker-compose.prod.yml up -d --scale api=6
```

- `api` — the request fleet. `RUN_SCHEDULER=false`. Scale it to taste.
- `api-worker` — **exactly one**, `RUN_SCHEDULER=true`. It drives the colour and crash
  clocks. Two of these would open every round twice; it is kept out of the load
  balancer so a slow settlement is never also a slow page.
- Caddy load-balances across the `api` replicas by re-resolving the service name on each
  request, and pins a client to a replica with a cookie. The pin is not for websockets —
  those are a single connection — but for the long-polling fallback, whose handshake is
  spread over several requests.

Rule of thumb per replica: **one CPU core, around 20,000 concurrent sockets**. A hundred
thousand players therefore wants six or more replicas, and more cores than a small VPS
has. Past one machine, run the same compose file on a second host pointed at the same
Postgres and Valkey, and put both behind the load balancer.

## What each piece carries

**Sockets.** Memory is roughly 10 KB per connection once Socket.IO's buffers are counted,
so 20k sockets is about 200 MB plus the heap — comfortable on 1 GB. The real limit is the
broadcast: a colour result at 100k players is 100k frames, and the work is spread across
replicas because each one only writes to its own sockets. Compression is off on purpose;
it would be CPU and a buffer per socket for payloads of a few hundred bytes.

**Reads.** The lobby catalogue, leaderboard, rules and content are cached for 15–300
seconds, with a single-flight guard so an expired key is reloaded once rather than by
every request that arrives in that instant. The same answers carry `Cache-Control`, so a
CDN in front answers most of them without touching us at all. The catalogue costs four
queries a minute at any traffic level.

**Writes.** This is the part that does not cache. A bet is a transaction: lock the user
row, insert a ledger entry, update the cached balance. At 100k players betting once per
30-second round that is roughly 3,300 transactions a second. A tuned Postgres on NVMe
does a few thousand write transactions a second, so this is the component to watch
first, and the one that decides whether a second database machine is needed.

Each row lock is per player, so players never queue behind each other — only behind
themselves, which is exactly the serialisation a balance needs.

**Connections.** Every replica keeps its own pool, so the replicas talk to pgbouncer
(transaction pooling, 5,000 client slots onto 40 server connections) rather than straight
to Postgres. `DATABASE_URL` carries `pgbouncer=true` so Prisma does not rely on prepared
statements a pooled session cannot keep; migrations use `DIRECT_DATABASE_URL` and bypass
the pooler, because they need a session of their own.

## Capacity in one line

One VPS does not hold a hundred thousand concurrent players — no amount of code makes it.
What the code now does is let the fleet grow sideways: six to eight API replicas across
two or three machines, Postgres on its own box with NVMe and a read replica for reports,
Valkey on its own, and Cloudflare absorbing the cacheable reads. The application layer
scales linearly; the database is the part that needs a bigger machine rather than more of
them.

## Checking it

```sh
# Several thousand sockets watching real rounds
k6 run -e VUS=2000 infra/k6/colour-sockets.js

# Bets through the real ledger
k6 run -e VUS=500 -e DURATION=5m infra/k6/api-load.js
```

Watch, in order: Postgres `xact_commit`/s and lock waits, then API event-loop lag, then
Valkey `ops/sec`. The first of those to bend is the limit.

Two checks worth running by hand after any change to the socket or cache layer:

1. Start a second API with `RUN_SCHEDULER=false` on another port, connect a Socket.IO
   client to it, and confirm round events still arrive — they can only have come through
   Valkey.
2. `GET /api/health` reports `cache: false` when Valkey is unreachable, and the site keeps
   serving: caches miss, limits fall back to per-instance. Degraded, not down.

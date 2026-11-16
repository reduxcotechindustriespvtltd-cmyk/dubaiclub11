# Load tests

Both scripts expect the API to be running with rate limiting off, since they deliberately
exceed the per-IP limits a real player would never reach:

```bash
NODE_ENV=staging THROTTLE_DISABLED=true node apps/api/dist/main.js
```

| Script | What it does |
| --- | --- |
| `colour-sockets.js` | 1,000 concurrent Socket.IO watchers on the colour rounds |
| `api-load.js` | Reading the round clock and placing bets over HTTP |

```bash
k6 run infra/k6/colour-sockets.js                      # the 1,000-socket target
k6 run -e SOCKETS=200 -e DURATION=1m infra/k6/colour-sockets.js
k6 run -e VUS=200 infra/k6/api-load.js
```

`colour-sockets.js` speaks the Engine.IO v4 frame protocol directly, because k6 has no
Socket.IO client. If the handshake metric is empty, the namespace join failed — check that
the API is reachable at `SOCKET_URL` and that `/colour` is still the namespace name.

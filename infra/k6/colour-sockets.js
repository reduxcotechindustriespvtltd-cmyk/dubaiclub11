/**
 * 1,000 concurrent Socket.IO clients watching colour rounds.
 *
 * k6 has no Socket.IO client, so this speaks the Engine.IO v4 frame protocol directly over
 * a raw websocket: the server opens with "0{...}", the client joins the namespace with
 * "40/colour,", events arrive as "42/colour,[name,payload]", and the server's "2" ping
 * must be answered with "3" or it closes the connection after the ping timeout.
 *
 *   k6 run infra/k6/colour-sockets.js
 *   k6 run -e SOCKETS=200 -e DURATION=2m infra/k6/colour-sockets.js
 */
import ws from 'k6/ws';
import { check } from 'k6';
import { Counter, Rate, Trend } from 'k6/metrics';

const BASE = __ENV.SOCKET_URL || 'ws://localhost:4000';
const SOCKETS = Number(__ENV.SOCKETS || 1000);
const DURATION = __ENV.DURATION || '3m';
const MODE = __ENV.MODE || '30s';

const handshakeTime = new Trend('socketio_handshake_ms', true);
const roundEvents = new Counter('round_events_received');
const resultEvents = new Counter('round_results_received');
const connectErrors = new Rate('socket_connect_errors');

export const options = {
  scenarios: {
    watchers: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: '30s', target: SOCKETS },
        { duration: DURATION, target: SOCKETS },
        { duration: '15s', target: 0 },
      ],
      gracefulRampDown: '15s',
    },
  },
  thresholds: {
    // A client that never completes the namespace handshake is a failure, not slow.
    socketio_handshake_ms: ['p(95)<2000'],
    socket_connect_errors: ['rate<0.01'],
    // Every watcher should see at least one round event in a three-minute window.
    round_events_received: ['count>0'],
  },
};

export default function () {
  const url = `${BASE}/socket.io/?EIO=4&transport=websocket`;
  const started = Date.now();
  let joined = false;

  const response = ws.connect(url, {}, (socket) => {
    socket.on('open', () => {
      // Join the /colour namespace; Engine.IO "4" = message, Socket.IO "0" = connect.
      socket.send('40/colour,');
    });

    socket.on('message', (raw) => {
      // Engine.IO ping: answer or be disconnected.
      if (raw === '2') {
        socket.send('3');
        return;
      }

      if (raw.startsWith('40/colour,')) {
        joined = true;
        handshakeTime.add(Date.now() - started);
        socket.send(`42/colour,["subscribe",{"mode":"${MODE}"}]`);
        return;
      }

      if (raw.startsWith('42/colour,')) {
        const payload = raw.slice('42/colour,'.length);
        roundEvents.add(1);
        if (payload.includes('round:result')) resultEvents.add(1);
      }
    });

    socket.on('error', () => connectErrors.add(true));

    // Hold the connection for the test window, like a real player watching rounds.
    socket.setTimeout(() => socket.close(), 180_000);
  });

  connectErrors.add(response.status !== 101);
  check(response, { 'websocket upgraded': (r) => r.status === 101 });
  check(joined, { 'joined the colour namespace': (value) => value === true });
}

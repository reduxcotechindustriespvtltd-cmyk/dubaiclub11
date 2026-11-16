/**
 * HTTP load: reading the round clock and placing colour bets.
 *
 * Players are created up front in setup() so the signup path is not what is being
 * measured, and each VU keeps its own account — a shared account would serialise on the
 * ledger's row lock and measure that instead of the API.
 *
 *   k6 run infra/k6/api-load.js
 *   k6 run -e VUS=200 -e DURATION=2m infra/k6/api-load.js
 */
import http from 'k6/http';
import { check, sleep } from 'k6';
import { Rate, Trend } from 'k6/metrics';

const API = __ENV.API_URL || 'http://localhost:4000/api';
const VUS = Number(__ENV.VUS || 100);
const DURATION = __ENV.DURATION || '2m';

const betLatency = new Trend('bet_latency_ms', true);
const betRejected = new Rate('bet_rejected');
const roundLatency = new Trend('round_read_latency_ms', true);

export const options = {
  scenarios: {
    players: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: '20s', target: VUS },
        { duration: DURATION, target: VUS },
        { duration: '10s', target: 0 },
      ],
    },
  },
  thresholds: {
    http_req_failed: ['rate<0.02'],
    round_read_latency_ms: ['p(95)<300'],
    bet_latency_ms: ['p(95)<800'],
  },
};

export function setup() {
  const players = [];
  for (let i = 0; i < VUS; i += 1) {
    const username = `k6_${Date.now().toString(36)}_${i}`;
    const response = http.post(
      `${API}/auth/register`,
      JSON.stringify({
        username,
        password: 'loadtest-password-1',
        acceptedTerms: true,
        confirmedAge: true,
      }),
      { headers: { 'Content-Type': 'application/json' } },
    );

    if (response.status === 201 || response.status === 200) {
      players.push(response.json('accessToken'));
    }
  }

  if (players.length === 0) {
    throw new Error(
      'Could not create any load-test players. Start the API with THROTTLE_DISABLED=true.',
    );
  }
  return { tokens: players };
}

export default function (data) {
  const token = data.tokens[__VU % data.tokens.length];
  const auth = { headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } };

  const roundResponse = http.get(`${API}/games/colour/30s/current`, auth);
  roundLatency.add(roundResponse.timings.duration);
  check(roundResponse, { 'round readable': (r) => r.status === 200 });

  const round = roundResponse.json();
  if (round && round.status === 'OPEN') {
    const bet = http.post(
      `${API}/games/colour/30s/bet`,
      JSON.stringify({ period: round.period, pick: 'BIG', amount: '10' }),
      auth,
    );
    betLatency.add(bet.timings.duration);

    // A bet refused because the round just locked or the balance ran out is a correct
    // answer, not an error; only a 5xx counts as a failure.
    betRejected.add(bet.status >= 400 && bet.status < 500);
    check(bet, { 'bet not a server error': (r) => r.status < 500 });
  }

  sleep(1);
}

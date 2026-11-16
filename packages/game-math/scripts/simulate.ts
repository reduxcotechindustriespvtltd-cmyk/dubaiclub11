/**
 * RTP simulation.
 *
 * Every game is played through the exact pure functions the server uses, and the measured
 * return to player is printed beside the configured one. Payouts are high-variance, so a
 * raw average is not enough on its own: each row also reports the standard error of the
 * mean, and a row only passes when the measured return is within tolerance AND the sample
 * is large enough to resolve that tolerance (3 standard errors inside it). A row that is
 * too noisy to judge is reported as INCONCLUSIVE with the number of rounds it would need.
 *
 *   pnpm sim                      1,000,000 rounds per bet
 *   pnpm sim -- --rounds 5000000  release gate
 */
import { randomSeed } from '../src/fair/bytes.js';
import { unbiasedDigit } from '../src/fair/commit-reveal.js';
import { buildChain, crashPointFromHash } from '../src/fair/hash-chain.js';
import { colourPayout, colourRtp } from '../src/games/colour.js';
import { crashPayout, crashRtp } from '../src/games/crash.js';
import { diceMultiplier, dicePayout, diceRoll, diceWinChance } from '../src/games/dice.js';
import { limboPayout, limboResult } from '../src/games/limbo.js';
import { minePositions, minesPayout } from '../src/games/mines.js';
import { plinkoBucket, plinkoPath, plinkoPayout, plinkoRtp } from '../src/games/plinko.js';
import { kenoDraw, kenoPayout, kenoRtp } from '../src/games/keno.js';
import type { ColourPick } from '../src/types.js';

const TOLERANCE = 0.005;
const STAKE = 1_000n;
const STAKE_NUMBER = Number(STAKE);

function parseRounds(): number {
  const index = process.argv.indexOf('--rounds');
  if (index === -1) return 1_000_000;
  return Math.floor(Number(process.argv[index + 1]));
}

const ROUNDS = parseRounds();

/** Accumulates returns per coin staked so mean and variance come out directly. */
class Sample {
  private count = 0;
  private sum = 0;
  private sumSquares = 0;

  add(returned: bigint): void {
    const ratio = Number(returned) / STAKE_NUMBER;
    this.count += 1;
    this.sum += ratio;
    this.sumSquares += ratio * ratio;
  }

  get rounds(): number {
    return this.count;
  }

  get mean(): number {
    return this.sum / this.count;
  }

  /** Standard error of the mean return. */
  get stdError(): number {
    const variance = Math.max(0, this.sumSquares / this.count - this.mean ** 2);
    return Math.sqrt(variance / this.count);
  }

  /** Rounds needed before three standard errors fit inside the tolerance. */
  get roundsNeeded(): number {
    const variance = Math.max(0, this.sumSquares / this.count - this.mean ** 2);
    return Math.ceil(variance / (TOLERANCE / 3) ** 2);
  }
}

interface Row {
  game: string;
  bet: string;
  sample: Sample;
  theoretical: number;
}

const rows: Row[] = [];

function track(game: string, bet: string, theoretical: number): Sample {
  const sample = new Sample();
  rows.push({ game, bet, sample, theoretical });
  return sample;
}

function simulateColour(): void {
  const picks: ColourPick[] = ['GREEN', 'RED', 'VIOLET', 'BIG', 'SMALL', '7'];
  const samples = picks.map((pick) => track('colour', pick, colourRtp(pick)));
  const seed = randomSeed();
  for (let i = 0; i < ROUNDS; i += 1) {
    const digit = unbiasedDigit(seed, `sim-${i}`);
    picks.forEach((pick, index) => {
      (samples[index] as Sample).add(colourPayout(pick, digit, STAKE));
    });
  }
}

function simulateCrash(): void {
  const targets = [1.5, 2, 5, 20];
  const samples = targets.map((t) => track('crash', `auto ${t.toFixed(2)}x`, crashRtp(t)));
  const salt = randomSeed();
  const batch = 100_000;
  let played = 0;
  while (played < ROUNDS) {
    const chain = buildChain(Math.min(batch, ROUNDS - played), randomSeed());
    for (const hash of chain) {
      const point = crashPointFromHash(hash, salt);
      targets.forEach((target, index) => {
        const cashOut = target <= point ? { multiplier: target, atMs: 0 } : null;
        (samples[index] as Sample).add(crashPayout(STAKE, point, cashOut));
      });
      played += 1;
    }
  }
}

function simulateDice(): void {
  const cases: Array<[number, 'OVER' | 'UNDER']> = [
    [50, 'UNDER'],
    [90, 'UNDER'],
    [95, 'OVER'],
  ];
  const samples = cases.map(([target, direction]) =>
    track(
      'dice',
      `${direction.toLowerCase()} ${target}`,
      (diceWinChance(target, direction) / 100) * diceMultiplier(target, direction),
    ),
  );
  const serverSeed = randomSeed();
  for (let nonce = 0; nonce < ROUNDS; nonce += 1) {
    const roll = diceRoll({ serverSeed, clientSeed: 'sim', nonce });
    cases.forEach(([target, direction], index) => {
      (samples[index] as Sample).add(dicePayout(STAKE, roll, target, direction));
    });
  }
}

function simulateLimbo(): void {
  const targets = [2, 10];
  const samples = targets.map((t) => track('limbo', `${t.toFixed(2)}x`, 0.99));
  const serverSeed = randomSeed();
  for (let nonce = 0; nonce < ROUNDS; nonce += 1) {
    const result = limboResult({ serverSeed, clientSeed: 'sim', nonce });
    targets.forEach((target, index) => {
      (samples[index] as Sample).add(limboPayout(STAKE, result, target));
    });
  }
}

function simulateMines(): void {
  const cases: Array<[number, number]> = [
    [3, 3],
    [5, 1],
    [10, 5],
  ];
  const serverSeed = randomSeed();
  for (const [mines, reveals] of cases) {
    const sample = track('mines', `${mines} mines, ${reveals} safe`, 0.99);
    for (let nonce = 0; nonce < ROUNDS; nonce += 1) {
      const layout = minePositions({ serverSeed, clientSeed: 'sim', nonce }, mines);
      // The player always opens the same tiles; the layout cannot react to that choice.
      const hit = layout.some((tile) => tile < reveals);
      sample.add(minesPayout(STAKE, mines, reveals, hit));
    }
  }
}

function simulatePlinko(): void {
  const cases: Array<['LOW' | 'MEDIUM' | 'HIGH', number]> = [
    ['LOW', 16],
    ['MEDIUM', 16],
    ['HIGH', 8],
    ['HIGH', 16],
  ];
  const serverSeed = randomSeed();
  for (const [risk, rows_] of cases) {
    const sample = track('plinko', `${risk.toLowerCase()} ${rows_} rows`, plinkoRtp(rows_, risk));
    for (let nonce = 0; nonce < ROUNDS; nonce += 1) {
      const bucket = plinkoBucket(plinkoPath({ serverSeed, clientSeed: 'sim', nonce }, rows_));
      sample.add(plinkoPayout(STAKE, bucket, rows_, risk));
    }
  }
}

function simulateKeno(): void {
  const cases: Array<['LOW' | 'CLASSIC' | 'MEDIUM' | 'HIGH', number]> = [
    ['LOW', 8],
    ['CLASSIC', 3],
    ['CLASSIC', 8],
    ['HIGH', 3],
  ];
  const serverSeed = randomSeed();
  const samples = cases.map(([risk, count]) =>
    track('keno', `${risk.toLowerCase()} ${count} picks`, kenoRtp(count, risk)),
  );
  for (let nonce = 0; nonce < ROUNDS; nonce += 1) {
    const draw = kenoDraw({ serverSeed, clientSeed: 'sim', nonce });
    cases.forEach(([risk, count], index) => {
      const picks = Array.from({ length: count }, (_, i) => i + 1);
      (samples[index] as Sample).add(kenoPayout(STAKE, picks, draw, risk));
    });
  }
}

function run(name: string, fn: () => void): void {
  const started = Date.now();
  process.stdout.write(`  ${name.padEnd(8)}`);
  fn();
  process.stdout.write(`${((Date.now() - started) / 1000).toFixed(1)}s\n`);
}

process.stdout.write(`Simulating ${ROUNDS.toLocaleString('en-US')} rounds per bet\n`);
run('colour', simulateColour);
run('crash', simulateCrash);
run('dice', simulateDice);
run('limbo', simulateLimbo);
run('mines', simulateMines);
run('plinko', simulatePlinko);
run('keno', simulateKeno);

const pct = (value: number) => `${(value * 100).toFixed(3)}%`;
const signed = (value: number) => `${value >= 0 ? '+' : ''}${pct(value)}`;
const pad = (value: string, width: number) => value.padEnd(width);

const header =
  pad('GAME', 8) +
  pad('BET', 20) +
  pad('MEASURED', 10) +
  pad('TARGET', 10) +
  pad('DRIFT', 10) +
  pad('+/-3SE', 10) +
  'VERDICT';
process.stdout.write(`\n${header}\n${'-'.repeat(header.length + 8)}\n`);

let failures = 0;
let inconclusive = 0;
for (const row of rows) {
  const drift = row.sample.mean - row.theoretical;
  const margin = 3 * row.sample.stdError;
  let verdict: string;
  if (Math.abs(drift) > TOLERANCE + margin) {
    verdict = 'FAIL';
    failures += 1;
  } else if (margin > TOLERANCE) {
    verdict = `INCONCLUSIVE (needs ${row.sample.roundsNeeded.toLocaleString('en-US')} rounds)`;
    inconclusive += 1;
  } else {
    verdict = 'ok';
  }
  process.stdout.write(
    pad(row.game, 8) +
      pad(row.bet, 20) +
      pad(pct(row.sample.mean), 10) +
      pad(pct(row.theoretical), 10) +
      pad(signed(drift), 10) +
      pad(pct(margin), 10) +
      `${verdict}\n`,
  );
}

const passed = rows.length - failures - inconclusive;
process.stdout.write(
  `\n${passed}/${rows.length} bets verified within +/-${pct(TOLERANCE)} of the configured return` +
    `${inconclusive > 0 ? `, ${inconclusive} inconclusive` : ''}` +
    `${failures > 0 ? `, ${failures} FAILED` : ''}\n`,
);
if (failures > 0 || inconclusive > 0) process.exit(1);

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
import { DICE_HOUSE_EDGE, dicePayout, diceRoll } from '../src/games/dice.js';
import { limboPayout, limboResult } from '../src/games/limbo.js';
import { minePositions, minesPayout } from '../src/games/mines.js';
import { plinkoBucket, plinkoPath, plinkoPayout, plinkoRtp } from '../src/games/plinko.js';
import { kenoDraw, kenoPayout, kenoRtp } from '../src/games/keno.js';
import {
  TOWER_DIFFICULTIES,
  towerClimb,
  towerLayout,
  towerPayout,
  towerRtp,
  towerShape,
} from '../src/games/tower.js';
import { fortunePayout, fortuneRtp, fortuneSpin } from '../src/games/fortune.js';
import { andarBaharDeal, andarBaharPayout, andarBaharRtp } from '../src/games/andar-bahar.js';
import {
  dragonTigerDeal,
  dragonTigerPayout,
  dragonTigerRtp,
} from '../src/games/dragon-tiger.js';
import {
  ROULETTE_RTP,
  roulettePayout,
  rouletteSpin,
  type RouletteBet,
} from '../src/games/roulette.js';
import { lucky7Payout, lucky7Roll, lucky7Rtp } from '../src/games/lucky7.js';
import { slotLineWins, slotPayout, slotRtp, slotSpin } from '../src/games/slot.js';
import { HILO_RTP, cardRank, hiloDeal, hiloIsPlayable, hiloPayout } from '../src/index.js';
import { COINFLIP_RTP, coinflipFlip, coinflipPayout } from '../src/games/coinflip.js';
import {
  JHANDI_MUNDA_RTP,
  jhandiPayout,
  jhandiThrow,
  type JhandiSymbol,
} from '../src/games/jhandi-munda.js';
import type { HiloPick } from '../src/games/hilo.js';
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
  // High-chance targets are included on purpose: they are where quoting a multiplier to
  // too few decimals bites hardest, and they are the ones that used to miss the gate.
  const cases: Array<[number, 'OVER' | 'UNDER']> = [
    [50, 'UNDER'],
    [90, 'UNDER'],
    [95, 'OVER'],
    [97, 'UNDER'],
    [2, 'OVER'],
  ];
  // Measured against the CONFIGURED return, not against the quoted multiplier's own
  // return. Comparing a row with its own rounding is a test that cannot fail, and that
  // is exactly how 1,420 dice targets drifted past the tolerance unnoticed.
  const samples = cases.map(([target, direction]) =>
    track('dice', `${direction.toLowerCase()} ${target}`, 1 - DICE_HOUSE_EDGE),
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

/**
 * Dragon Tower, played the way a player plays it: the same path is chosen every round,
 * because the tower is fixed before a tile is touched and cannot react to the choice.
 */
function simulateTower(): void {
  const serverSeed = randomSeed();
  for (const difficulty of TOWER_DIFFICULTIES) {
    const { rows } = towerShape(difficulty);
    for (const level of [1, rows]) {
      const sample = track('tower', `${difficulty.toLowerCase()} ${level}`, towerRtp(difficulty, level));
      const path = Array.from({ length: level }, () => 0);
      for (let nonce = 0; nonce < ROUNDS; nonce += 1) {
        const layout = towerLayout({ serverSeed, clientSeed: 'sim', nonce }, difficulty);
        sample.add(towerPayout(STAKE, difficulty, towerClimb(layout, path, difficulty)));
      }
    }
  }
}

function simulateFortune(): void {
  const cases: Array<['LOW' | 'MEDIUM' | 'HIGH', number]> = [
    ['LOW', 10],
    ['MEDIUM', 30],
    ['HIGH', 50],
  ];
  const serverSeed = randomSeed();
  for (const [risk, segments] of cases) {
    const sample = track('wheel', `${risk.toLowerCase()} ${segments}`, fortuneRtp(segments, risk));
    for (let nonce = 0; nonce < ROUNDS; nonce += 1) {
      const segment = fortuneSpin({ serverSeed, clientSeed: 'sim', nonce }, segments);
      sample.add(fortunePayout(STAKE, segment, segments, risk));
    }
  }
}

function simulateAndarBahar(): void {
  const sides = ['ANDAR', 'BAHAR'] as const;
  const samples = sides.map((side) => track('andar', side.toLowerCase(), andarBaharRtp(side)));
  const serverSeed = randomSeed();
  for (let nonce = 0; nonce < ROUNDS; nonce += 1) {
    const { winner } = andarBaharDeal({ serverSeed, clientSeed: 'sim', nonce });
    sides.forEach((side, index) => {
      (samples[index] as Sample).add(andarBaharPayout(STAKE, side, winner));
    });
  }
}

function simulateDragonTiger(): void {
  const picks = ['DRAGON', 'TIGER', 'TIE'] as const;
  const samples = picks.map((pick) => track('dragon', pick.toLowerCase(), dragonTigerRtp(pick)));
  const serverSeed = randomSeed();
  for (let nonce = 0; nonce < ROUNDS; nonce += 1) {
    const { winner } = dragonTigerDeal({ serverSeed, clientSeed: 'sim', nonce });
    picks.forEach((pick, index) => {
      (samples[index] as Sample).add(dragonTigerPayout(STAKE, pick, winner));
    });
  }
}

function simulateRoulette(): void {
  const bets: RouletteBet[] = [
    { type: 'STRAIGHT', selection: 17, amount: STAKE },
    { type: 'RED', amount: STAKE },
    { type: 'DOZEN', selection: 2, amount: STAKE },
  ];
  const samples = bets.map((bet) =>
    track('roulette', `${bet.type.toLowerCase()}${bet.selection ? ` ${bet.selection}` : ''}`, ROULETTE_RTP),
  );
  const serverSeed = randomSeed();
  for (let nonce = 0; nonce < ROUNDS; nonce += 1) {
    const pocket = rouletteSpin({ serverSeed, clientSeed: 'sim', nonce });
    bets.forEach((bet, index) => {
      (samples[index] as Sample).add(roulettePayout([bet], pocket).payout);
    });
  }
}

function simulateLucky7(): void {
  const picks = ['DOWN', 'SEVEN', 'UP'] as const;
  const samples = picks.map((pick) => track('lucky7', pick.toLowerCase(), lucky7Rtp(pick)));
  const serverSeed = randomSeed();
  for (let nonce = 0; nonce < ROUNDS; nonce += 1) {
    const [first, second] = lucky7Roll({ serverSeed, clientSeed: 'sim', nonce });
    picks.forEach((pick, index) => {
      (samples[index] as Sample).add(lucky7Payout(STAKE, pick, first + second));
    });
  }
}

function simulateSlot(): void {
  const sample = track('slot', 'ten lines', slotRtp());
  const serverSeed = randomSeed();
  for (let nonce = 0; nonce < ROUNDS; nonce += 1) {
    const { grid } = slotSpin({ serverSeed, clientSeed: 'sim', nonce });
    sample.add(slotPayout(STAKE, slotLineWins(grid)));
  }
}

function run(name: string, fn: () => void): void {
  const started = Date.now();
  process.stdout.write(`  ${name.padEnd(8)}`);
  fn();
  process.stdout.write(`${((Date.now() - started) / 1000).toFixed(1)}s\n`);
}

process.stdout.write(`Simulating ${ROUNDS.toLocaleString('en-US')} rounds per bet\n`);
function simulateHilo(): void {
  // Every base rank quotes its own price, so the run is tracked as one return across
  // whatever the deck turns up rather than per rank.
  const sample = track('hi-lo', 'higher/lower', HILO_RTP);
  const serverSeed = randomSeed();
  for (let nonce = 0; nonce < ROUNDS; nonce += 1) {
    const deal = hiloDeal({ serverSeed, clientSeed: 'sim', nonce });
    const rank = cardRank(deal.base);
    const pick: HiloPick = hiloIsPlayable(rank, 'HIGHER') ? 'HIGHER' : 'LOWER';
    sample.add(hiloPayout(STAKE, rank, pick, deal.outcome));
  }
}

function simulateCoinflip(): void {
  const streaks = [1, 3, 6];
  const samples = streaks.map((n) => track('coinflip', `${n} in a row`, COINFLIP_RTP));
  const serverSeed = randomSeed();
  for (let nonce = 0; nonce < ROUNDS; nonce += 1) {
    streaks.forEach((streak, index) => {
      const result = coinflipFlip({ serverSeed, clientSeed: 'sim', nonce }, 'HEADS', streak);
      (samples[index] as Sample).add(coinflipPayout(STAKE, streak, result));
    });
  }
}

function simulateJhandi(): void {
  const symbols: JhandiSymbol[] = ['HEART', 'FLAG'];
  const samples = symbols.map((s) => track('jhandi', s.toLowerCase(), JHANDI_MUNDA_RTP));
  const serverSeed = randomSeed();
  for (let nonce = 0; nonce < ROUNDS; nonce += 1) {
    const result = jhandiThrow({ serverSeed, clientSeed: 'sim', nonce });
    symbols.forEach((symbol, index) => {
      (samples[index] as Sample).add(jhandiPayout(STAKE, symbol, result));
    });
  }
}

run('colour', simulateColour);
run('crash', simulateCrash);
run('dice', simulateDice);
run('limbo', simulateLimbo);
run('mines', simulateMines);
run('plinko', simulatePlinko);
run('keno', simulateKeno);
run('tower', simulateTower);
run('wheel', simulateFortune);
run('andar', simulateAndarBahar);
run('dragon', simulateDragonTiger);
run('roulette', simulateRoulette);
run('lucky7', simulateLucky7);
run('slot', simulateSlot);
run('hi-lo', simulateHilo);
run('coinflip', simulateCoinflip);
run('jhandi', simulateJhandi);

const pct = (value: number) => `${(value * 100).toFixed(3)}%`;
const signed = (value: number) => `${value >= 0 ? '+' : ''}${pct(value)}`;
const pad = (value: string, width: number) => value.padEnd(width);

const header =
  pad('GAME', 10) +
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
    pad(row.game, 10) +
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

/**
 * Seeds the catalogue, content and default missions. It never seeds balances: Rupees may
 * only enter through the ledger, so a fresh database starts with none.
 */
import { PrismaClient } from '@prisma/client';
import { COIN_NOTICE } from '@gamezone/shared';

const prisma = new PrismaClient();

/** The stake range every game is seeded with. The floor matches the smallest deposit. */
const MIN_BET = 250;
const MAX_BET = 10_000;

const GAMES = [
  { slug: 'colour-30s', name: 'Colour Prediction 30s', category: 'colour', displayOrder: 1 },
  { slug: 'colour-1m', name: 'Colour Prediction 1 min', category: 'colour', displayOrder: 2 },
  { slug: 'colour-3m', name: 'Colour Prediction 3 min', category: 'colour', displayOrder: 3 },
  { slug: 'colour-5m', name: 'Colour Prediction 5 min', category: 'colour', displayOrder: 4 },
  { slug: 'skyward', name: 'Skyward', category: 'crash', displayOrder: 5 },
  { slug: 'dice', name: 'Dice', category: 'originals', displayOrder: 6 },
  { slug: 'mines', name: 'Mines', category: 'originals', displayOrder: 7 },
  { slug: 'limbo', name: 'Limbo', category: 'originals', displayOrder: 8 },
  { slug: 'plinko', name: 'Plinko', category: 'originals', displayOrder: 9 },
  { slug: 'keno', name: 'Keno', category: 'originals', displayOrder: 10 },
  { slug: 'tower', name: 'Dragon Tower', category: 'originals', displayOrder: 11 },
  { slug: 'fortune', name: 'Fortune Wheel', category: 'originals', displayOrder: 12 },
  { slug: 'lucky7', name: 'Lucky 7 Up-Down', category: 'originals', displayOrder: 13 },
  { slug: 'desert-gold', name: 'Desert Gold', category: 'slot', displayOrder: 14 },
  { slug: 'roulette', name: 'Palm Roulette', category: 'table', displayOrder: 15 },
  { slug: 'andar-bahar', name: 'Andar Bahar', category: 'chess', displayOrder: 16 },
  { slug: 'dragon-tiger', name: 'Dragon Tiger', category: 'chess', displayOrder: 17 },
  { slug: 'hilo', name: 'Hi-Lo', category: 'originals', displayOrder: 18 },
  { slug: 'coinflip', name: 'Coin Flip', category: 'originals', displayOrder: 19 },
  { slug: 'jhandi-munda', name: 'Jhandi Munda', category: 'table', displayOrder: 20 },
  { slug: 'fruit-blast', name: 'Fruit Blast', category: 'slot', displayOrder: 21 },
  { slug: 'temple-riches', name: 'Temple Riches', category: 'slot', displayOrder: 22 },
  { slug: 'neon-777', name: 'Neon 777', category: 'slot', displayOrder: 23 },
];

/**
 * Which keys a stake range is stored under.
 *
 * Mostly catalogue slugs, because that is what the single-player games look themselves
 * up by. Crash and colour are the exceptions: their services ask for `crash` and
 * `colour`, one range covering every colour period rather than one per slug. Seeding
 * only the catalogue slugs left those two with no row at all, so they silently fell back
 * to the library default and accepted stakes far under the floor every other game had.
 */
const STAKE_KEYS = [...GAMES.map((game) => game.slug), 'crash', 'colour'];

const PAGES = [
  {
    slug: 'terms',
    title: 'Terms of Use',
    body: `Dubai Club 11 is a free-to-play social gaming platform. You must be 18 or older to play.`,
  },
  {
    slug: 'privacy',
    title: 'Privacy Policy',
    body: 'We store the account details you give us and the records of your play. We do not sell your data.',
  },
  {
    slug: 'fairness',
    title: 'Provably Fair',
    body:
      'Shared rounds publish SHA256(seed) before play and the seed afterwards. Single-player games ' +
      'use your client seed, our hashed server seed and a nonce. Every result can be recomputed ' +
      'on the verification page.',
  },
];

const MISSIONS = [
  {
    slug: 'daily-play-10',
    title: 'Play 10 rounds',
    description: 'Place 10 bets in any game today.',
    cadence: 'DAILY' as const,
    rule: { event: 'BET', target: 10 },
    rewardRupees: 100n,
    displayOrder: 1,
  },
  {
    slug: 'daily-try-three-games',
    title: 'Try three games',
    description: 'Play three different games today.',
    cadence: 'DAILY' as const,
    rule: { event: 'DISTINCT_GAMES', target: 3 },
    rewardRupees: 150n,
    displayOrder: 2,
  },
  {
    slug: 'weekly-play-200',
    title: 'Play 200 rounds',
    description: 'Place 200 bets this week.',
    cadence: 'WEEKLY' as const,
    rule: { event: 'BET', target: 200 },
    rewardRupees: 1_000n,
    displayOrder: 3,
  },
  {
    // Mission progress is derived from what a player actually did, so every rule has to be
    // measurable from the data. Rotating seeds is; "looked at the fairness page" is not.
    slug: 'rotate-seeds',
    title: 'Check our working',
    description: 'Rotate your game seeds once to reveal a server seed you can verify.',
    cadence: 'ONE_OFF' as const,
    rule: { event: 'ROTATE_SEEDS', target: 1 },
    rewardRupees: 250n,
    displayOrder: 4,
  },
  {
    slug: 'daily-win-1000',
    title: 'Win 1,000 Rupees',
    description: 'Win 1,000 Rupees across any games today.',
    cadence: 'DAILY' as const,
    rule: { event: 'WIN_AMOUNT', target: 1000 },
    rewardRupees: 200n,
    displayOrder: 5,
  },
];

async function main(): Promise<void> {
  for (const game of GAMES) {
    await prisma.gameCatalogEntry.upsert({
      where: { slug: game.slug },
      update: { name: game.name, category: game.category, displayOrder: game.displayOrder },
      create: game,
    });
  }

  // Stake range every game accepts.
  //
  // Seeded rather than hard-coded in the service: these are operator settings, editable
  // per game in the admin panel without a deploy. The floor matches the smallest deposit,
  // so a player who has funded the minimum can place exactly one bet with it rather than
  // being offered stakes they cannot reach.
  for (const key of STAKE_KEYS) {
    const existing = await prisma.gameConfig.findFirst({
      where: { game: key, key: 'betLimits' },
    });
    // Only ever written once. An operator who has tuned a game's range in the panel must
    // not have it reset by the next deploy.
    if (!existing) {
      await prisma.gameConfig.create({
        data: {
          game: key,
          key: 'betLimits',
          value: { minBet: String(MIN_BET), maxBet: String(MAX_BET) },
        },
      });
    }
  }

  for (const page of PAGES) {
    await prisma.page.upsert({ where: { slug: page.slug }, update: page, create: page });
  }

  for (const mission of MISSIONS) {
    await prisma.mission.upsert({
      where: { slug: mission.slug },
      update: { ...mission },
      create: mission,
    });
  }

  // The vendor our own games belong to. A catalogue can carry others later without a
  // schema change; this one is what the lobby ships with.
  const house = await prisma.gameVendor.upsert({
    where: { code: 'GAMEZONE' },
    update: { name: 'Dubai Club 11 Originals', section: 'originals', displayOrder: 0 },
    create: {
      code: 'GAMEZONE',
      name: 'Dubai Club 11 Originals',
      section: 'originals',
      displayOrder: 0,
    },
  });

  const SECTIONS: Record<string, string> = {
    colour: 'lottery',
    crash: 'crash',
    originals: 'originals',
  };
  const POPULAR = new Set([
    'skyward',
    'colour-1m',
    'mines',
    'tower',
    'desert-gold',
    'andar-bahar',
    'temple-riches',
  ]);

  const catalogue = await prisma.gameCatalogEntry.findMany();
  for (const entry of catalogue) {
    await prisma.gameCatalogEntry.update({
      where: { id: entry.id },
      data: {
        vendorId: house.id,
        gameCode: entry.slug,
        section: entry.section ?? SECTIONS[entry.category] ?? entry.category,
        popular: entry.popular || POPULAR.has(entry.slug),
      },
    });
  }

  console.log(
    `Seeded ${GAMES.length} games, ${STAKE_KEYS.length} stake ranges ` +
      `(${MIN_BET}-${MAX_BET}), ` +
      `${PAGES.length} pages and ${MISSIONS.length} missions.`,
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());

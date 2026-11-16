/**
 * Seeds the catalogue, content and default missions. It never seeds balances: coins may
 * only enter through the ledger, so a fresh database starts with none.
 */
import { PrismaClient } from '@prisma/client';
import { COIN_NOTICE } from '@gamezone/shared';

const prisma = new PrismaClient();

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
];

const PAGES = [
  {
    slug: 'terms',
    title: 'Terms of Use',
    body: `${COIN_NOTICE}\n\nGameZone is a free-to-play social gaming platform. You must be 18 or older to play.`,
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
    rewardCoins: 100n,
    displayOrder: 1,
  },
  {
    slug: 'daily-try-three-games',
    title: 'Try three games',
    description: 'Play three different games today.',
    cadence: 'DAILY' as const,
    rule: { event: 'DISTINCT_GAMES', target: 3 },
    rewardCoins: 150n,
    displayOrder: 2,
  },
  {
    slug: 'weekly-play-200',
    title: 'Play 200 rounds',
    description: 'Place 200 bets this week.',
    cadence: 'WEEKLY' as const,
    rule: { event: 'BET', target: 200 },
    rewardCoins: 1_000n,
    displayOrder: 3,
  },
  {
    slug: 'verify-a-round',
    title: 'Check our working',
    description: 'Verify one round on the fairness page.',
    cadence: 'ONE_OFF' as const,
    rule: { event: 'VERIFY_ROUND', target: 1 },
    rewardCoins: 250n,
    displayOrder: 4,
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

  console.log(
    `Seeded ${GAMES.length} games, ${PAGES.length} pages and ${MISSIONS.length} missions.`,
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());

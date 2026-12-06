import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CacheService } from '../common/redis/cache.service';
import { OWN_GAME_RTP, OWN_GAME_SLUGS } from '../games/own-games';

/** A win worth putting in the ticker. */
const TICKER_MIN_MULTIPLIER = 5;

export interface CatalogueGame {
  slug: string;
  gameCode: string | null;
  name: string;
  vendorCode: string | null;
  category: string;
  section: string;
  imgUrl: string | null;
  imgUrl2: string | null;
  /** Percent, or null when a single figure would misrepresent the game. */
  winOdds: number | null;
  minBet: string;
  maxBet: string;
  popular: boolean;
  isMaintain: boolean;
  href: string | null;
  /**
   * Who decided the result. `gamezone` means our published algorithm, which the
   * verification page can recompute. `vendor` means the supplier's own generator, which
   * it cannot — and the game screen says so rather than implying otherwise.
   */
  fairness: 'gamezone' | 'vendor';
}

@Injectable()
export class CatalogueService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: CacheService,
  ) {}

  /**
   * The lobby in one call: vendors by section, games grouped the way the lobby shows
   * them, and the recent big wins.
   *
   * This is the single most requested answer on the site — every visitor asks for it
   * before anything else — and the most expensive, since the win ticker unions three bet
   * tables. It is held for fifteen seconds, which turns any amount of traffic into four
   * queries a minute. The clock is stamped after the cache rather than inside it, so a
   * cached lobby never hands out a server time that is fifteen seconds stale.
   */
  async catalogue() {
    const lobby = await this.cache.wrap('catalogue', 15, () => this.load());
    return { ...lobby, serverTime: new Date().toISOString() };
  }

  private async load() {
    const [vendors, entries, wins] = await Promise.all([
      this.prisma.gameVendor.findMany({
        where: { enabled: true },
        orderBy: [{ displayOrder: 'asc' }, { name: 'asc' }],
      }),
      this.prisma.gameCatalogEntry.findMany({
        where: { enabled: true },
        orderBy: [{ displayOrder: 'asc' }, { name: 'asc' }],
        include: { vendor: { select: { code: true, maintenance: true, section: true } } },
      }),
      this.recentWins(),
    ]);

    const games: CatalogueGame[] = entries.map((entry) => {
      const section = entry.section ?? entry.vendor?.section ?? entry.category;
      return {
        slug: entry.slug,
        gameCode: entry.gameCode,
        name: entry.name,
        vendorCode: entry.vendor?.code ?? null,
        category: entry.category,
        section,
        imgUrl: entry.thumbnailUrl,
        imgUrl2: entry.thumbnailUrl2,
        winOdds: rtpFor(entry.slug, entry.publishedRtp),
        minBet: entry.minBet.toString(),
        maxBet: entry.maxBet.toString(),
        popular: entry.popular,
        // A vendor in maintenance takes its whole shelf down with it.
        isMaintain: entry.maintenance || (entry.vendor?.maintenance ?? false),
        href: hrefFor(entry.slug, entry.vendor?.code ?? null),
        fairness: OWN_GAME_SLUGS.has(entry.slug) ? 'gamezone' : 'vendor',
      };
    });

    const bySection = games.reduce<Record<string, CatalogueGame[]>>((acc, game) => {
      (acc[game.section] ??= []).push(game);
      return acc;
    }, {});

    return {
      vendors: vendors.map((vendor) => ({
        code: vendor.code,
        name: vendor.name,
        section: vendor.section,
        logoUrl: vendor.logoUrl,
        isMaintain: vendor.maintenance,
      })),
      popular: games.filter((game) => game.popular),
      sections: bySection,
      games,
      awardRecordList: wins,
    };
  }

  /**
   * Recent wins across every game, for the lobby ticker.
   *
   * These are real settled bets. Usernames are masked the way a public board should mask
   * them, and nothing is invented to fill the list: a quiet hour returns a short list.
   */
  private async recentWins(take = 12) {
    const rows = await this.prisma.$queryRaw<
      Array<{
        game: string;
        username: string;
        amount: bigint;
        payout: bigint;
        createdAt: Date;
      }>
    >(Prisma.sql`
      SELECT game, username, amount, payout, "createdAt" FROM (
        -- An originals bet settles in the same request that places it, so its
        -- creation time is also the time it was decided.
        SELECT lower(o.game::text) AS game, u.username, o.amount, o.payout, o."createdAt"
          FROM "OriginalsBet" o JOIN "User" u ON u.id = o."userId"
         WHERE o.payout > 0
        UNION ALL
        SELECT 'skyward', u.username, c.amount, c.payout, c."settledAt" AS "createdAt"
          FROM "CrashBet" c JOIN "User" u ON u.id = c."userId"
         WHERE c.payout > 0 AND c."settledAt" IS NOT NULL
        UNION ALL
        SELECT 'colour', u.username, b.amount, b.payout, b."settledAt" AS "createdAt"
          FROM "Bet" b JOIN "User" u ON u.id = b."userId"
         WHERE b.payout > 0 AND b."settledAt" IS NOT NULL
      ) wins
      WHERE amount > 0 AND payout >= amount * ${TICKER_MIN_MULTIPLIER}
      ORDER BY "createdAt" DESC
      LIMIT ${take}
    `);

    return rows.map((row) => ({
      game: row.game,
      username: maskUsername(row.username),
      multiple: Number(row.payout) / Number(row.amount),
      payout: row.payout.toString(),
      at: row.createdAt.toISOString(),
    }));
  }
}

/**
 * Where a game opens. Ours have their own screens; a supplier's game opens in the frame
 * that talks to that supplier, and a row with no supplier at all has nowhere to go.
 */
function hrefFor(slug: string, vendorCode: string | null): string | null {
  const own = HREF[slug];
  if (own) return own;
  return vendorCode ? `/games/provider/${slug}` : null;
}

/** Where each of our games lives on the site. */
const HREF: Record<string, string> = {
  'colour-30s': '/games/colour/30s',
  'colour-1m': '/games/colour/1m',
  'colour-3m': '/games/colour/3m',
  'colour-5m': '/games/colour/5m',
  skyward: '/games/crash',
  dice: '/games/dice',
  mines: '/games/mines',
  limbo: '/games/limbo',
  plinko: '/games/plinko',
  keno: '/games/keno',
  tower: '/games/tower',
  fortune: '/games/fortune',
  roulette: '/games/roulette',
  'andar-bahar': '/games/andar-bahar',
  'dragon-tiger': '/games/dragon-tiger',
  lucky7: '/games/lucky7',
  hilo: '/games/hilo',
  coinflip: '/games/coinflip',
  'jhandi-munda': '/games/jhandi-munda',
  'desert-gold': '/games/desert-gold',
  'fruit-blast': '/games/fruit-blast',
  'temple-riches': '/games/temple-riches',
  'neon-777': '/games/neon-777',
};

/**
 * A game we run answers from its own maths, and from nothing else: a figure stored on
 * the row is ignored outright rather than used as a fallback, so colour — which has no
 * single honest return — reports none instead of whatever was typed in.
 */
function rtpFor(slug: string, published: Prisma.Decimal | null): number | null {
  if (OWN_GAME_SLUGS.has(slug)) {
    const own = OWN_GAME_RTP[slug];
    return own === undefined ? null : Number(own.toFixed(2));
  }
  return published === null ? null : Number(published);
}

/** `swiftotter` becomes `swi***ter`: recognisable to its owner, not to anyone else. */
function maskUsername(username: string): string {
  if (username.length <= 4) return `${username.slice(0, 1)}***`;
  return `${username.slice(0, 3)}***${username.slice(-3)}`;
}

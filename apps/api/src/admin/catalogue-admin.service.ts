import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService, type AuditContext } from './audit.service';
import { CATALOGUE_SECTIONS, OWN_GAME_SLUGS } from '../games/own-games';

export interface VendorInput {
  code: string;
  name: string;
  section: string;
  logoUrl?: string | null;
  enabled?: boolean;
  maintenance?: boolean;
  displayOrder?: number;
}

export interface CatalogueGameInput {
  slug: string;
  name: string;
  category: string;
  section?: string | null;
  vendorCode?: string | null;
  gameCode?: string | null;
  thumbnailUrl?: string | null;
  thumbnailUrl2?: string | null;
  minBet?: string;
  maxBet?: string;
  enabled?: boolean;
  maintenance?: boolean;
  popular?: boolean;
  displayOrder?: number;
  publishedRtp?: number | null;
}

/**
 * The catalogue the admin panel edits: which vendors exist, which games are listed,
 * their artwork, order, and whether they are on the board at all.
 *
 * What this cannot do is change a result or a return. Enabling, ordering and naming are
 * presentation; the odds of a game we run come from its maths, and the only figure an
 * admin may type is the published return of a game supplied by somebody else.
 */
@Injectable()
export class CatalogueAdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  vendors() {
    return this.prisma.gameVendor.findMany({
      orderBy: [{ displayOrder: 'asc' }, { name: 'asc' }],
      include: { _count: { select: { games: true } } },
    });
  }

  async upsertVendor(input: VendorInput, context: AuditContext) {
    assertSection(input.section);

    const before = await this.prisma.gameVendor.findUnique({ where: { code: input.code } });
    const vendor = await this.prisma.gameVendor.upsert({
      where: { code: input.code },
      create: {
        code: input.code,
        name: input.name,
        section: input.section,
        logoUrl: input.logoUrl ?? null,
        enabled: input.enabled ?? true,
        maintenance: input.maintenance ?? false,
        displayOrder: input.displayOrder ?? 0,
      },
      update: {
        name: input.name,
        section: input.section,
        logoUrl: input.logoUrl ?? null,
        ...(input.enabled === undefined ? {} : { enabled: input.enabled }),
        ...(input.maintenance === undefined ? {} : { maintenance: input.maintenance }),
        ...(input.displayOrder === undefined ? {} : { displayOrder: input.displayOrder }),
      },
    });

    await this.audit.record({
      ...context,
      action: before ? 'catalogue.vendor.updated' : 'catalogue.vendor.created',
      entityType: 'GameVendor',
      entityId: vendor.id,
      before,
      after: vendor,
    });

    return vendor;
  }

  async deleteVendor(code: string, context: AuditContext) {
    const vendor = await this.prisma.gameVendor.findUnique({ where: { code } });
    if (!vendor) throw new NotFoundException('No vendor with that code');

    // Its games stay listed, unattached, rather than vanishing with it.
    await this.prisma.gameVendor.delete({ where: { code } });
    await this.audit.record({
      ...context,
      action: 'catalogue.vendor.deleted',
      entityType: 'GameVendor',
      entityId: vendor.id,
      before: vendor,
      after: null,
    });
  }

  games() {
    return this.prisma.gameCatalogEntry.findMany({
      orderBy: [{ displayOrder: 'asc' }, { name: 'asc' }],
      include: { vendor: { select: { code: true, name: true } } },
    });
  }

  async upsertGame(input: CatalogueGameInput, context: AuditContext) {
    if (input.section) assertSection(input.section);
    if (OWN_GAME_SLUGS.has(input.slug) && input.publishedRtp != null) {
      throw new BadRequestException(
        'This game is run here, so its return comes from its maths and cannot be set by hand',
      );
    }

    const vendor = input.vendorCode
      ? await this.prisma.gameVendor.findUnique({ where: { code: input.vendorCode } })
      : null;
    if (input.vendorCode && !vendor) throw new NotFoundException('No vendor with that code');

    const before = await this.prisma.gameCatalogEntry.findUnique({ where: { slug: input.slug } });
    const data = {
      name: input.name,
      category: input.category,
      section: input.section ?? null,
      vendorId: vendor?.id ?? null,
      gameCode: input.gameCode ?? null,
      thumbnailUrl: input.thumbnailUrl ?? null,
      thumbnailUrl2: input.thumbnailUrl2 ?? null,
      ...(input.minBet === undefined ? {} : { minBet: BigInt(input.minBet) }),
      ...(input.maxBet === undefined ? {} : { maxBet: BigInt(input.maxBet) }),
      ...(input.enabled === undefined ? {} : { enabled: input.enabled }),
      ...(input.maintenance === undefined ? {} : { maintenance: input.maintenance }),
      ...(input.popular === undefined ? {} : { popular: input.popular }),
      ...(input.displayOrder === undefined ? {} : { displayOrder: input.displayOrder }),
      publishedRtp:
        input.publishedRtp == null ? null : new Prisma.Decimal(input.publishedRtp.toFixed(2)),
    };

    const game = await this.prisma.gameCatalogEntry.upsert({
      where: { slug: input.slug },
      create: { slug: input.slug, ...data },
      update: data,
    });

    await this.audit.record({
      ...context,
      action: before ? 'catalogue.game.updated' : 'catalogue.game.created',
      entityType: 'GameCatalogEntry',
      entityId: game.id,
      before,
      after: game,
    });

    return game;
  }

  async deleteGame(slug: string, context: AuditContext) {
    if (OWN_GAME_SLUGS.has(slug)) {
      throw new BadRequestException(
        'This game is run here. Disable it to take it off the board rather than deleting its row',
      );
    }

    const game = await this.prisma.gameCatalogEntry.findUnique({ where: { slug } });
    if (!game) throw new NotFoundException('No game with that slug');

    await this.prisma.gameCatalogEntry.delete({ where: { slug } });
    await this.audit.record({
      ...context,
      action: 'catalogue.game.deleted',
      entityType: 'GameCatalogEntry',
      entityId: game.id,
      before: game,
      after: null,
    });
  }

  /** Reorders in one go, so dragging a list does not fire a request per row. */
  async reorderGames(slugs: string[], context: AuditContext) {
    await this.prisma.$transaction(
      slugs.map((slug, index) =>
        this.prisma.gameCatalogEntry.update({ where: { slug }, data: { displayOrder: index } }),
      ),
    );

    await this.audit.record({
      ...context,
      action: 'catalogue.games.reordered',
      entityType: 'GameCatalogEntry',
      before: null,
      after: { slugs },
    });
  }
}

function assertSection(section: string): void {
  if (!CATALOGUE_SECTIONS.includes(section)) {
    throw new BadRequestException(`Section must be one of ${CATALOGUE_SECTIONS.join(', ')}`);
  }
}

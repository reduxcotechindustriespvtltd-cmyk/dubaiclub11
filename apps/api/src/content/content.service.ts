import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CacheService } from '../common/redis/cache.service';

/**
 * Site content. Every read here is the same for every visitor and changes only when an
 * admin edits it, so each one is cached: at a hundred thousand players the lobby's text
 * should not be a hundred thousand queries a minute. Admin writes clear the keys, so an
 * edit still shows up at once rather than after the TTL.
 */
@Injectable()
export class ContentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: CacheService,
  ) {}

  async games() {
    return this.cache.wrap('content:games', 60, () => this.loadGames());
  }

  private async loadGames() {
    const entries = await this.prisma.gameCatalogEntry.findMany({
      where: { enabled: true },
      orderBy: { displayOrder: 'asc' },
    });
    return entries.map((entry) => ({
      slug: entry.slug,
      name: entry.name,
      category: entry.category,
      thumbnailUrl: entry.thumbnailUrl,
      minBet: entry.minBet.toString(),
      maxBet: entry.maxBet.toString(),
    }));
  }

  async banners(now = new Date()) {
    return this.cache.wrap('content:banners', 30, () => this.loadBanners(now));
  }

  private async loadBanners(now: Date) {
    return this.prisma.banner.findMany({
      where: {
        enabled: true,
        OR: [{ startsAt: null }, { startsAt: { lte: now } }],
        AND: [{ OR: [{ endsAt: null }, { endsAt: { gte: now } }] }],
      },
      orderBy: { displayOrder: 'asc' },
    });
  }

  async announcements(now = new Date()) {
    return this.cache.wrap('content:announcements', 30, () => this.loadAnnouncements(now));
  }

  private async loadAnnouncements(now: Date) {
    return this.prisma.announcement.findMany({
      where: {
        enabled: true,
        OR: [{ startsAt: null }, { startsAt: { lte: now } }],
        AND: [{ OR: [{ endsAt: null }, { endsAt: { gte: now } }] }],
      },
      orderBy: [{ pinned: 'desc' }, { createdAt: 'desc' }],
      take: 10,
    });
  }

  async faq() {
    return this.cache.wrap('content:faq', 300, () => this.loadFaq());
  }

  private async loadFaq() {
    return this.prisma.faqItem.findMany({
      where: { published: true },
      orderBy: [{ category: 'asc' }, { displayOrder: 'asc' }],
    });
  }

  async page(slug: string) {
    // A miss that throws is never stored, so an unpublished page cannot be cached as a
    // 404 and keep answering that way after it is published.
    return this.cache.wrap(`content:page:${slug}`, 300, async () => {
      const page = await this.prisma.page.findFirst({ where: { slug, published: true } });
      if (!page) throw new NotFoundException('That page does not exist');
      return { slug: page.slug, title: page.title, body: page.body };
    });
  }

  async createTicket(input: { userId?: string; email?: string; subject: string; body: string }) {
    const ticket = await this.prisma.supportTicket.create({ data: input });
    return { id: ticket.id, createdAt: ticket.createdAt.toISOString() };
  }
}

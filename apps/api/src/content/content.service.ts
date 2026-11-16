import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class ContentService {
  constructor(private readonly prisma: PrismaService) {}

  async games() {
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
    return this.prisma.faqItem.findMany({
      where: { published: true },
      orderBy: [{ category: 'asc' }, { displayOrder: 'asc' }],
    });
  }

  async page(slug: string) {
    const page = await this.prisma.page.findFirst({ where: { slug, published: true } });
    if (!page) throw new NotFoundException('That page does not exist');
    return { slug: page.slug, title: page.title, body: page.body };
  }

  async createTicket(input: { userId?: string; email?: string; subject: string; body: string }) {
    const ticket = await this.prisma.supportTicket.create({ data: input });
    return { id: ticket.id, createdAt: ticket.createdAt.toISOString() };
  }
}

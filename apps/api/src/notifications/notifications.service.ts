import { Injectable, Logger } from '@nestjs/common';
import { NotificationChannel } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { PushService } from './push.service';

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly push: PushService,
  ) {}

  async list(userId: string, take = 30) {
    const rows = await this.prisma.notification.findMany({
      where: { OR: [{ userId }, { userId: null }] },
      orderBy: { createdAt: 'desc' },
      take: Math.min(take, 100),
    });

    return rows.map((row) => ({
      id: row.id,
      title: row.title,
      body: row.body,
      linkUrl: row.linkUrl,
      readAt: row.readAt?.toISOString() ?? null,
      createdAt: row.createdAt.toISOString(),
    }));
  }

  async unreadCount(userId: string): Promise<number> {
    return this.prisma.notification.count({
      where: { OR: [{ userId }, { userId: null }], readAt: null },
    });
  }

  async markRead(userId: string, id: string): Promise<void> {
    await this.prisma.notification.updateMany({
      where: { id, OR: [{ userId }, { userId: null }] },
      data: { readAt: new Date() },
    });
  }

  async markAllRead(userId: string): Promise<void> {
    await this.prisma.notification.updateMany({
      where: { OR: [{ userId }, { userId: null }], readAt: null },
      data: { readAt: new Date() },
    });
  }

  async registerToken(userId: string, token: string, platform: string): Promise<void> {
    await this.prisma.pushToken.upsert({
      where: { token },
      update: { userId, platform, lastSeenAt: new Date() },
      create: { userId, token, platform },
    });
  }

  async removeToken(token: string): Promise<void> {
    await this.prisma.pushToken.deleteMany({ where: { token } });
  }

  /**
   * Creates an in-app notification and, when push is configured, delivers it to the
   * recipients' devices. A null userId means everybody.
   */
  async publish(input: {
    userId?: string | null;
    title: string;
    body: string;
    linkUrl?: string;
    push?: boolean;
  }) {
    const notification = await this.prisma.notification.create({
      data: {
        userId: input.userId ?? null,
        channel: input.push ? NotificationChannel.PUSH : NotificationChannel.IN_APP,
        title: input.title,
        body: input.body,
        linkUrl: input.linkUrl ?? null,
        sentAt: new Date(),
      },
    });

    if (!input.push) {
      return { id: notification.id, pushConfigured: this.push.configured, delivered: 0 };
    }

    const tokens = await this.prisma.pushToken.findMany({
      where: input.userId ? { userId: input.userId } : {},
      select: { token: true },
    });

    const result = await this.push.send(
      tokens.map((row) => row.token),
      { title: input.title, body: input.body, linkUrl: input.linkUrl },
    );

    // Tokens the service told us are dead are removed rather than retried forever.
    if (result.staleTokens.length > 0) {
      await this.prisma.pushToken.deleteMany({ where: { token: { in: result.staleTokens } } });
      this.logger.log(`Removed ${result.staleTokens.length} unregistered push token(s)`);
    }

    return {
      id: notification.id,
      pushConfigured: result.configured,
      delivered: result.delivered,
      recipients: tokens.length,
    };
  }
}

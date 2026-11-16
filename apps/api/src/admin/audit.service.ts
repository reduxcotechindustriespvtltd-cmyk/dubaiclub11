import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { TransactionClient } from '../wallet/ledger.types';

export interface AuditContext {
  adminId: string | null;
  ip?: string;
  userAgent?: string;
}

export interface AuditEntry extends AuditContext {
  action: string;
  entityType: string;
  entityId?: string;
  before?: unknown;
  after?: unknown;
  reason?: string;
}

/**
 * Append-only record of every admin write: who, what, before, after, when, from where.
 *
 * `record` takes an optional transaction so the log is written in the same transaction as
 * the change it describes. A change that rolls back leaves no audit entry claiming it
 * happened, and a change that commits cannot commit without one.
 */
@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  async record(entry: AuditEntry, tx?: TransactionClient): Promise<void> {
    const client = tx ?? this.prisma;
    await client.auditLog.create({
      data: {
        adminId: entry.adminId,
        action: entry.action,
        entityType: entry.entityType,
        entityId: entry.entityId ?? null,
        before: (entry.before ?? null) as Prisma.InputJsonValue,
        after: (entry.after ?? null) as Prisma.InputJsonValue,
        reason: entry.reason ?? null,
        ip: entry.ip ?? null,
        userAgent: entry.userAgent ?? null,
      },
    });
  }

  async list(options: {
    adminId?: string;
    entityType?: string;
    entityId?: string;
    action?: string;
    from?: Date;
    to?: Date;
    take?: number;
    cursor?: string;
  }) {
    const rows = await this.prisma.auditLog.findMany({
      where: {
        ...(options.adminId ? { adminId: options.adminId } : {}),
        ...(options.entityType ? { entityType: options.entityType } : {}),
        ...(options.entityId ? { entityId: options.entityId } : {}),
        ...(options.action ? { action: options.action } : {}),
        ...(options.from || options.to
          ? {
              createdAt: {
                ...(options.from ? { gte: options.from } : {}),
                ...(options.to ? { lte: options.to } : {}),
              },
            }
          : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: Math.min(options.take ?? 50, 200),
      ...(options.cursor ? { cursor: { id: options.cursor }, skip: 1 } : {}),
      include: { admin: { select: { email: true, name: true } } },
    });

    return rows.map((row) => ({
      id: row.id,
      admin: row.admin ? { email: row.admin.email, name: row.admin.name } : null,
      action: row.action,
      entityType: row.entityType,
      entityId: row.entityId,
      before: row.before,
      after: row.after,
      reason: row.reason,
      ip: row.ip,
      createdAt: row.createdAt.toISOString(),
    }));
  }
}

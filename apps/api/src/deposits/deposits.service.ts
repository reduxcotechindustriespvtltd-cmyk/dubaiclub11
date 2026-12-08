import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DepositStatus, LedgerType, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { LedgerService } from '../wallet/ledger.service';
import { AuditContext, AuditService } from '../admin/audit.service';

/**
 * The smallest and largest payment a claim may be for.
 *
 * The same figures the deposit screen prices against. A claim outside them is refused on
 * submission rather than in review: the player is still looking at the screen, and an
 * amount nobody would approve is better refused while they can correct it.
 */
export const MIN_DEPOSIT = 250;
export const MAX_DEPOSIT = 1_00_00_000;

/**
 * What a deposit earns on top, by the amount paid in. Largest band first, so the first
 * match is the right one.
 *
 * This is the server's copy of the ladder the deposit screen advertises. It is the one
 * that decides what is actually credited — a figure a browser sends is a claim about a
 * promotion, not an instruction to pay one.
 */
export const CASHBACK_TIERS = [
  { from: 5000, percent: 50 },
  { from: 1000, percent: 25 },
  { from: 500, percent: 10 },
  { from: MIN_DEPOSIT, percent: 5 },
] as const;

export function cashbackFor(amount: bigint): bigint {
  const value = Number(amount);
  const tier = CASHBACK_TIERS.find((band) => value >= band.from);
  if (!tier) return 0n;
  // Floored, so the figure credited is never more than the percentage promised.
  return (amount * BigInt(tier.percent)) / 100n;
}

/**
 * Deposits: claims in, Rupees out, with a person in between.
 *
 * A player tells us they have paid and gives the reference their bank issued. Nothing is
 * credited at that point, because nothing has been checked — the claim sits in a queue
 * until somebody who can see the bank account says it arrived. That ordering is the whole
 * design: there is no path through this file where a request from a browser adds Rupees
 * to a balance.
 *
 * Approval credits twice over: the deposit itself, and the advertised cashback as a
 * separate entry. Separate because a report has to be able to tell money that came in
 * from money we gave away, and because the sum of DEPOSIT should be the takings rather
 * than the takings plus the promotion.
 */
@Injectable()
export class DepositsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ledger: LedgerService,
    private readonly audit: AuditService,
  ) {}

  /* ------------------------------- the player's side ------------------------------- */

  /**
   * Records a claim. Credits nothing.
   *
   * The reference is unique across the table, so the same transfer cannot be claimed
   * twice — not by a player who submits again after a timeout, and not by somebody who
   * has learned another player's reference.
   */
  async claim(userId: string, input: { amount: number; utr: string; orderId?: string }) {
    const utr = input.utr.trim();
    if (!/^\d{12}$/.test(utr)) {
      throw new BadRequestException('A UPI reference is 12 digits');
    }
    if (!Number.isInteger(input.amount)) {
      throw new BadRequestException('Enter the amount in whole Rupees');
    }
    if (input.amount < MIN_DEPOSIT || input.amount > MAX_DEPOSIT) {
      throw new BadRequestException(
        `Deposits are between ${MIN_DEPOSIT} and ${MAX_DEPOSIT} Rupees`,
      );
    }

    try {
      const claim = await this.prisma.depositClaim.create({
        data: {
          userId,
          amount: BigInt(input.amount),
          utr,
          orderId: input.orderId?.trim() || null,
        },
      });
      return {
        id: claim.id,
        status: claim.status,
        amount: claim.amount.toString(),
        utr: claim.utr,
        createdAt: claim.createdAt.toISOString(),
      };
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException(
          'That reference has already been submitted. If your Rupees have not arrived, contact support rather than sending it again.',
        );
      }
      throw error;
    }
  }

  /** A player's own claims, so they can see where each one got to. */
  async mine(userId: string, take = 20) {
    const claims = await this.prisma.depositClaim.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: Math.min(take, 100),
    });
    return claims.map((claim) => ({
      id: claim.id,
      amount: claim.amount.toString(),
      utr: claim.utr,
      status: claim.status,
      cashback: claim.cashback?.toString() ?? null,
      // The reason is shown to the player: somebody declined their money, and they are
      // owed the explanation rather than a status word.
      reason: claim.reason,
      createdAt: claim.createdAt.toISOString(),
      reviewedAt: claim.reviewedAt?.toISOString() ?? null,
    }));
  }

  /* -------------------------------- the review queue -------------------------------- */

  async list(options: { status?: DepositStatus; q?: string; take?: number }) {
    const query = options.q?.trim();
    const claims = await this.prisma.depositClaim.findMany({
      where: {
        ...(options.status ? { status: options.status } : {}),
        ...(query
          ? {
              OR: [
                { utr: { contains: query, mode: 'insensitive' } },
                { orderId: { contains: query, mode: 'insensitive' } },
                { user: { username: { contains: query, mode: 'insensitive' } } },
              ],
            }
          : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: Math.min(options.take ?? 100, 500),
      include: {
        user: {
          select: {
            id: true,
            username: true,
            displayName: true,
            balance: true,
            // Carried so the queue can block a player from the row it is reviewing,
            // rather than sending whoever spotted the problem off to another screen
            // to find the same person again.
            status: true,
            blockedUntil: true,
          },
        },
      },
    });

    return claims.map((claim) => ({
      id: claim.id,
      userId: claim.userId,
      username: claim.user.username,
      displayName: claim.user.displayName,
      balance: claim.user.balance.toString(),
      playerStatus: claim.user.status,
      playerBlockedUntil: claim.user.blockedUntil?.toISOString() ?? null,
      amount: claim.amount.toString(),
      // What approving would pay on top, worked out now so the queue can show it before
      // anybody clicks. Recomputed at approval from the amount, never trusted from here.
      cashback: (claim.cashback ?? cashbackFor(claim.amount)).toString(),
      utr: claim.utr,
      orderId: claim.orderId,
      status: claim.status,
      reason: claim.reason,
      createdAt: claim.createdAt.toISOString(),
      reviewedAt: claim.reviewedAt?.toISOString() ?? null,
      reviewedBy: claim.reviewedBy,
    }));
  }

  /** How many are waiting, for the badge on the queue. */
  async counts() {
    const grouped = await this.prisma.depositClaim.groupBy({
      by: ['status'],
      _count: { _all: true },
      _sum: { amount: true },
    });
    const totals: Record<DepositStatus, number> = { PENDING: 0, APPROVED: 0, DECLINED: 0 };
    const amounts: Record<DepositStatus, string> = { PENDING: '0', APPROVED: '0', DECLINED: '0' };
    for (const row of grouped) {
      totals[row.status] = row._count._all;
      amounts[row.status] = (row._sum.amount ?? 0n).toString();
    }
    return { counts: totals, amounts };
  }

  /**
   * Approves a claim and credits the player.
   *
   * Everything happens in one transaction: the row moves to APPROVED, the deposit and its
   * cashback are credited, and the audit record is written. The status change is
   * conditional on the row still being PENDING, so two operators clicking at the same
   * moment cannot both credit it — the second finds nothing to update and is told so.
   *
   * The ledger keys are derived from the claim's own id, so even a retried request that
   * somehow got past the status guard would write the same entry rather than a second one.
   */
  async approve(claimId: string, context: AuditContext) {
    return this.prisma.$transaction(async (tx) => {
      const claim = await tx.depositClaim.findUnique({ where: { id: claimId } });
      if (!claim) throw new NotFoundException('That deposit does not exist');
      if (claim.status !== DepositStatus.PENDING) {
        throw new ConflictException(`That deposit has already been ${claim.status.toLowerCase()}`);
      }

      // Conditional update: the guard that makes two simultaneous approvals safe.
      const moved = await tx.depositClaim.updateMany({
        where: { id: claimId, status: DepositStatus.PENDING },
        data: {
          status: DepositStatus.APPROVED,
          cashback: cashbackFor(claim.amount),
          reviewedAt: new Date(),
          reviewedBy: context.adminId ?? null,
          reason: null,
        },
      });
      if (moved.count === 0) {
        throw new ConflictException('That deposit was reviewed by somebody else just now');
      }

      const cashback = cashbackFor(claim.amount);

      const deposited = await this.ledger.apply(tx, {
        userId: claim.userId,
        delta: claim.amount,
        type: LedgerType.DEPOSIT,
        idempotencyKey: `deposit:${claim.id}`,
        ref: `deposit:${claim.utr}`,
        createdById: context.adminId ?? undefined,
      });

      let balance = deposited.balanceAfter;
      if (cashback > 0n) {
        const paid = await this.ledger.apply(tx, {
          userId: claim.userId,
          delta: cashback,
          type: LedgerType.CASHBACK,
          idempotencyKey: `deposit-cashback:${claim.id}`,
          ref: `deposit:${claim.utr}`,
          createdById: context.adminId ?? undefined,
        });
        balance = paid.balanceAfter;
      }

      await this.audit.record(
        {
          ...context,
          action: 'deposit.approve',
          entityType: 'DepositClaim',
          entityId: claim.id,
          before: { status: claim.status },
          after: {
            status: DepositStatus.APPROVED,
            amount: claim.amount.toString(),
            cashback: cashback.toString(),
            utr: claim.utr,
            balance: balance.toString(),
          },
        },
        tx,
      );

      return {
        id: claim.id,
        status: DepositStatus.APPROVED,
        credited: claim.amount.toString(),
        cashback: cashback.toString(),
        balance: balance.toString(),
      };
    });
  }

  /** Declines a claim. A reason is required, because the player is shown it. */
  async decline(claimId: string, reason: string, context: AuditContext) {
    const trimmed = reason?.trim() ?? '';
    if (trimmed.length < 5) {
      throw new BadRequestException(
        'Give a reason of at least 5 characters — the player is shown it',
      );
    }

    return this.prisma.$transaction(async (tx) => {
      const claim = await tx.depositClaim.findUnique({ where: { id: claimId } });
      if (!claim) throw new NotFoundException('That deposit does not exist');
      if (claim.status !== DepositStatus.PENDING) {
        throw new ConflictException(`That deposit has already been ${claim.status.toLowerCase()}`);
      }

      const moved = await tx.depositClaim.updateMany({
        where: { id: claimId, status: DepositStatus.PENDING },
        data: {
          status: DepositStatus.DECLINED,
          reason: trimmed,
          reviewedAt: new Date(),
          reviewedBy: context.adminId ?? null,
        },
      });
      if (moved.count === 0) {
        throw new ConflictException('That deposit was reviewed by somebody else just now');
      }

      await this.audit.record(
        {
          ...context,
          action: 'deposit.decline',
          entityType: 'DepositClaim',
          entityId: claim.id,
          before: { status: claim.status },
          after: { status: DepositStatus.DECLINED, utr: claim.utr },
          reason: trimmed,
        },
        tx,
      );

      return { id: claim.id, status: DepositStatus.DECLINED };
    });
  }

  /**
   * Approves or declines several at once.
   *
   * Each is its own transaction rather than one covering the batch: a single bad claim in
   * a selection of thirty should not roll back the twenty-nine that were fine. Every
   * outcome is reported back individually, so the screen can say which ones did not go
   * through and why instead of claiming the whole batch succeeded.
   */
  async review(
    ids: string[],
    action: 'approve' | 'decline',
    reason: string | undefined,
    context: AuditContext,
  ) {
    const results: Array<{ id: string; ok: boolean; error?: string }> = [];
    for (const id of ids) {
      try {
        if (action === 'approve') await this.approve(id, context);
        else await this.decline(id, reason ?? '', context);
        results.push({ id, ok: true });
      } catch (error) {
        results.push({
          id,
          ok: false,
          error: error instanceof Error ? error.message : 'Could not review that one',
        });
      }
    }
    return {
      approved: action === 'approve' ? results.filter((r) => r.ok).length : 0,
      declined: action === 'decline' ? results.filter((r) => r.ok).length : 0,
      failed: results.filter((r) => !r.ok),
    };
  }
}

import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { LedgerType } from '@prisma/client';
import { randomBytes } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { LedgerService } from '../wallet/ledger.service';
import { InsufficientBalanceError } from '../wallet/ledger.types';
import { GameConfigService } from '../games/game-config.service';
import { DemoProvider } from './demo.provider';
import type { GameProvider, WalletErrorCode, WalletReply, WalletRequest } from './provider.types';

const SESSION_MINUTES = 240;

/**
 * Supplier-run games.
 *
 * A supplier decides its own results on its own servers; we hold the Rupees. So the only
 * thing this service does is move Rupees on instruction, through the same ledger as
 * everything else, with the supplier's own reference as the idempotency key — because
 * suppliers retry, and a retried bet must not take the stake twice.
 *
 * What a supplier cannot do: pay a win that no bet of ours preceded, move Rupees for a
 * player whose session has expired, or take a balance below zero. And because their
 * results are theirs, their games are listed as such — nothing here claims a supplier's
 * round is verifiable with our seeds, because it is not.
 */
@Injectable()
export class ProvidersService {
  private readonly log = new Logger(ProvidersService.name);
  private readonly adapters = new Map<string, GameProvider>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly ledger: LedgerService,
    private readonly games: GameConfigService,
    config: ConfigService,
  ) {
    const demo = new DemoProvider(
      config.get<string>('providers.demo.secret'),
      config.get<string>('providers.demo.launchUrl'),
    );
    this.adapters.set(demo.code, demo);
  }

  adapter(code: string): GameProvider | null {
    return this.adapters.get(code.toUpperCase()) ?? null;
  }

  /** What the admin panel shows: which adapters exist and which are ready to use. */
  status() {
    return [...this.adapters.values()].map((adapter) => ({
      code: adapter.code,
      configured: adapter.configured,
    }));
  }

  /**
   * Opens a game for a player: a session token the supplier quotes back, and the URL to
   * put in the frame. A game that is unlisted, in maintenance, or whose supplier has no
   * credentials cannot be opened.
   */
  async launch(userId: string, slug: string, returnUrl: string, language = 'en') {
    const entry = await this.prisma.gameCatalogEntry.findUnique({
      where: { slug },
      include: { vendor: true },
    });

    if (!entry || !entry.enabled) throw new NotFoundException('No such game');
    if (!entry.vendor) throw new BadRequestException('That game has no supplier');
    if (entry.maintenance || entry.vendor.maintenance || !entry.vendor.enabled) {
      throw new BadRequestException('That game is unavailable at the moment');
    }

    const adapter = this.adapter(entry.vendor.code);
    if (!adapter) throw new BadRequestException('That supplier is not integrated');
    if (!adapter.configured) {
      throw new BadRequestException('That supplier has no credentials configured here');
    }

    const session = await this.prisma.providerSession.create({
      data: {
        token: randomBytes(24).toString('base64url'),
        userId,
        vendorCode: entry.vendor.code,
        gameCode: entry.gameCode ?? entry.slug,
        expiresAt: new Date(Date.now() + SESSION_MINUTES * 60_000),
      },
    });

    const url = await adapter.launchUrl({
      token: session.token,
      gameCode: session.gameCode,
      returnUrl,
      language,
    });

    return { url, token: session.token, expiresAt: session.expiresAt.toISOString() };
  }

  /** Handles one wallet call. Returns the error code to report, or the reply. */
  async wallet(request: WalletRequest): Promise<{ reply?: WalletReply; error?: WalletErrorCode }> {
    const session = await this.prisma.providerSession.findUnique({
      where: { token: request.token },
    });
    if (!session || session.closedAt) return { error: 'UNKNOWN_SESSION' };
    if (session.expiresAt.getTime() < Date.now()) return { error: 'SESSION_EXPIRED' };

    switch (request.operation) {
      case 'balance':
        return {
          reply: {
            balance: await this.ledger.balanceOf(session.userId),
            reference: request.reference,
          },
        };
      case 'bet':
        return this.move(session, request, -1);
      case 'win':
        return this.move(session, request, 1);
      case 'rollback':
        return this.rollback(session, request);
    }
  }

  private async move(
    session: { id: string; userId: string; vendorCode: string },
    request: WalletRequest,
    direction: 1 | -1,
  ): Promise<{ reply?: WalletReply; error?: WalletErrorCode }> {
    // A repeat of a call we already applied returns the same answer rather than moving
    // Rupees again — suppliers retry on any network hiccup.
    const seen = await this.prisma.providerTransaction.findUnique({
      where: { vendorCode_reference: { vendorCode: session.vendorCode, reference: request.reference } },
    });
    if (seen) {
      return {
        reply: {
          balance: await this.ledger.balanceOf(session.userId),
          reference: seen.id,
        },
      };
    }

    if (direction === -1) {
      const limits = await this.games.betLimits(session.vendorCode.toLowerCase());
      if (request.amount < limits.minBet || request.amount > limits.maxBet) {
        return { error: 'MALFORMED' };
      }
    }

    try {
      const movement = await this.prisma.$transaction(async (tx) => {
        const entry = await this.ledger.apply(tx, {
          userId: session.userId,
          delta: BigInt(direction) * request.amount,
          type: direction === -1 ? LedgerType.BET : LedgerType.WIN,
          idempotencyKey: `provider:${session.vendorCode}:${request.reference}`,
          ref: `${session.vendorCode}:${request.roundRef ?? request.reference}`,
        });

        return tx.providerTransaction.create({
          data: {
            sessionId: session.id,
            vendorCode: session.vendorCode,
            reference: request.reference,
            kind: request.operation,
            amount: request.amount,
            ledgerEntryId: entry.id,
            roundRef: request.roundRef ?? null,
          },
        });
      });

      return {
        reply: {
          balance: await this.ledger.balanceOf(session.userId),
          reference: movement.id,
        },
      };
    } catch (cause) {
      if (cause instanceof InsufficientBalanceError) return { error: 'INSUFFICIENT_FUNDS' };
      throw cause;
    }
  }

  /**
   * Undoes a movement the supplier has decided did not happen — a game that crashed
   * mid-round, usually. The reversal is a new ledger entry, never an edit of the old
   * one, and rolling the same reference back twice is a no-op.
   */
  private async rollback(
    session: { id: string; userId: string; vendorCode: string },
    request: WalletRequest,
  ): Promise<{ reply?: WalletReply; error?: WalletErrorCode }> {
    const target = request.undoes;
    if (!target) return { error: 'MALFORMED' };

    const original = await this.prisma.providerTransaction.findUnique({
      where: { vendorCode_reference: { vendorCode: session.vendorCode, reference: target } },
    });
    if (!original) return { error: 'UNKNOWN_REFERENCE' };

    if (original.rolledBackAt) {
      return {
        reply: { balance: await this.ledger.balanceOf(session.userId), reference: original.id },
      };
    }

    await this.prisma.$transaction(async (tx) => {
      await this.ledger.apply(tx, {
        userId: session.userId,
        // A bet reversed pays the stake back; a win reversed takes it away again.
        delta: original.kind === 'bet' ? original.amount : -original.amount,
        type: LedgerType.REFUND,
        idempotencyKey: `provider:${session.vendorCode}:rollback:${target}`,
        ref: `${session.vendorCode}:${original.roundRef ?? target}`,
      });

      await tx.providerTransaction.update({
        where: { id: original.id },
        data: { rolledBackAt: new Date() },
      });

      await tx.providerTransaction.create({
        data: {
          sessionId: session.id,
          vendorCode: session.vendorCode,
          reference: request.reference,
          kind: 'rollback',
          amount: original.amount,
          roundRef: original.roundRef,
        },
      });
    });

    return {
      reply: { balance: await this.ledger.balanceOf(session.userId), reference: original.id },
    };
  }
}

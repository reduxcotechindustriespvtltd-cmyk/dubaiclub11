import { Injectable } from '@nestjs/common';
import { SeedPair } from '@prisma/client';
import { randomSeed, sha256Hex } from '@gamezone/game-math';
import { PrismaService } from '../../prisma/prisma.service';
import { TransactionClient } from '../../wallet/ledger.types';

/**
 * Owns the server-seed / client-seed / nonce triple for the single-player games.
 *
 * A player always has exactly one active pair. They can see its hashed server seed at any
 * time and choose their own client seed; rotating reveals the old server seed so every bet
 * made with it can be checked after the fact.
 */
@Injectable()
export class SeedPairService {
  constructor(private readonly prisma: PrismaService) {}

  async active(userId: string): Promise<SeedPair> {
    const existing = await this.prisma.seedPair.findFirst({
      where: { userId, active: true },
      orderBy: { createdAt: 'desc' },
    });
    return existing ?? this.create(userId);
  }

  private async create(userId: string, clientSeed?: string): Promise<SeedPair> {
    const serverSeed = randomSeed();
    return this.prisma.seedPair.create({
      data: {
        userId,
        serverSeed,
        serverSeedHash: sha256Hex(serverSeed),
        clientSeed: clientSeed ?? randomSeed().slice(0, 16),
      },
    });
  }

  /**
   * Retires the current pair, reveals its server seed, and issues a new one.
   * The player may carry their client seed over or set a new one.
   */
  async rotate(userId: string, clientSeed?: string) {
    const current = await this.active(userId);

    const [revealed, next] = await this.prisma.$transaction([
      this.prisma.seedPair.update({
        where: { id: current.id },
        data: { active: false, revealedAt: new Date() },
      }),
      this.prisma.seedPair.create({
        data: {
          userId,
          serverSeed: randomSeed(),
          serverSeedHash: '',
          clientSeed: clientSeed ?? current.clientSeed,
        },
      }),
    ]);

    // The hash has to be of the seed that was actually stored.
    const withHash = await this.prisma.seedPair.update({
      where: { id: next.id },
      data: { serverSeedHash: sha256Hex(next.serverSeed) },
    });

    return {
      revealed: {
        serverSeed: revealed.serverSeed,
        serverSeedHash: revealed.serverSeedHash,
        clientSeed: revealed.clientSeed,
        betsPlayed: revealed.nonce,
      },
      current: this.publicPair(withHash),
    };
  }

  /** Changing the client seed starts a fresh pair, so the nonce sequence stays unambiguous. */
  async setClientSeed(userId: string, clientSeed: string) {
    return this.rotate(userId, clientSeed);
  }

  /** Takes the next nonce for a bet. Must run inside the bet's transaction. */
  async nextNonce(tx: TransactionClient, seedPairId: string): Promise<number> {
    const updated = await tx.seedPair.update({
      where: { id: seedPairId },
      data: { nonce: { increment: 1 } },
      select: { nonce: true },
    });
    return updated.nonce;
  }

  /** What a player may see about their own active pair: never the live server seed. */
  publicPair(pair: SeedPair) {
    return {
      serverSeedHash: pair.serverSeedHash,
      clientSeed: pair.clientSeed,
      nonce: pair.nonce,
      createdAt: pair.createdAt.toISOString(),
    };
  }

  async revealedHistory(userId: string, take = 20) {
    const pairs = await this.prisma.seedPair.findMany({
      where: { userId, active: false, revealedAt: { not: null } },
      orderBy: { revealedAt: 'desc' },
      take: Math.min(take, 100),
    });

    return pairs.map((pair) => ({
      serverSeed: pair.serverSeed,
      serverSeedHash: pair.serverSeedHash,
      clientSeed: pair.clientSeed,
      betsPlayed: pair.nonce,
      revealedAt: pair.revealedAt?.toISOString() ?? null,
    }));
  }
}

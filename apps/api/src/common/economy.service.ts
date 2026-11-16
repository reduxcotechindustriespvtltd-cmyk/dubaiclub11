import { Injectable } from '@nestjs/common';
import { DEFAULT_ECONOMY } from '@gamezone/shared';
import { PrismaService } from '../prisma/prisma.service';

export type EconomyKey = keyof typeof DEFAULT_ECONOMY;

/**
 * Reads the economy knobs the admin panel can change. Values live in GameConfig as
 * append-only rows, so a historical round can always be replayed against the settings
 * that were in force when it ran.
 *
 * These are global settings. There is deliberately no per-player override: a lookup takes
 * no user id, so no code path can give one player different odds or rewards.
 */
@Injectable()
export class EconomyService {
  private cache = new Map<EconomyKey, { value: bigint | number; expiresAt: number }>();
  private static readonly TTL_MS = 30_000;

  constructor(private readonly prisma: PrismaService) {}

  async get<K extends EconomyKey>(key: K): Promise<(typeof DEFAULT_ECONOMY)[K]> {
    const cached = this.cache.get(key);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.value as (typeof DEFAULT_ECONOMY)[K];
    }

    const row = await this.prisma.gameConfig.findFirst({
      where: { game: 'economy', key, effectiveFrom: { lte: new Date() } },
      orderBy: { effectiveFrom: 'desc' },
    });

    const fallback = DEFAULT_ECONOMY[key];
    const value =
      row === null
        ? fallback
        : typeof fallback === 'bigint'
          ? BigInt(row.value as string | number)
          : Number(row.value);

    this.cache.set(key, { value, expiresAt: Date.now() + EconomyService.TTL_MS });
    return value as (typeof DEFAULT_ECONOMY)[K];
  }

  /** Clears the cache after an admin writes a new value. */
  invalidate(): void {
    this.cache.clear();
  }
}

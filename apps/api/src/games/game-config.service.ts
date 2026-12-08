import { Injectable } from '@nestjs/common';
import {
  DEFAULT_COLOUR_PAYOUTS,
  DEFAULT_WHEEL,
  assertWheel,
  type ColourPayouts,
  type WheelSegment,
} from '@gamezone/game-math';
import { PrismaService } from '../prisma/prisma.service';

export interface BetLimits {
  minBet: bigint;
  maxBet: bigint;
}

/**
 * Reads the global, versioned game settings.
 *
 * Every lookup is keyed by game only — there is no user id parameter anywhere in this
 * service, so no caller can obtain different multipliers or limits for a particular
 * player. Changes are new GameConfig rows and take effect for rounds that open after
 * them; a round that has already opened keeps the payouts copied onto it.
 */
@Injectable()
export class GameConfigService {
  private cache = new Map<string, { value: unknown; expiresAt: number }>();
  private static readonly TTL_MS = 15_000;

  constructor(private readonly prisma: PrismaService) {}

  async colourPayouts(): Promise<ColourPayouts> {
    return this.read('colour', 'payouts', DEFAULT_COLOUR_PAYOUTS);
  }

  /**
   * The invite wheel's segments. Global, like every other game setting — the lookup
   * takes no user id, so one player's wheel cannot be weighted differently from
   * another's. A stored wheel that does not validate falls back to the default rather
   * than being used, so a bad edit cannot take the wheel down.
   */
  async wheelSegments(): Promise<WheelSegment[]> {
    const stored = await this.read<WheelSegment[]>('wheel', 'segments', [...DEFAULT_WHEEL]);
    try {
      assertWheel(stored);
      return stored;
    } catch {
      return [...DEFAULT_WHEEL];
    }
  }

  /**
   * The stake a game accepts.
   *
   * The fallback below is a floor of last resort, for a database with no row for this
   * game. The figures that actually run are seeded per game and editable in the admin
   * panel — see `MIN_BET` in prisma/seed.ts — so changing a stake range is an operator
   * action, not a deploy.
   */
  async betLimits(game: string): Promise<BetLimits> {
    const raw = await this.read<{ minBet: string; maxBet: string }>(game, 'betLimits', {
      minBet: '10',
      maxBet: '10000',
    });
    return { minBet: BigInt(raw.minBet), maxBet: BigInt(raw.maxBet) };
  }

  async isEnabled(slug: string): Promise<boolean> {
    const entry = await this.prisma.gameCatalogEntry.findUnique({
      where: { slug },
      select: { enabled: true },
    });
    return entry?.enabled ?? true;
  }

  private async read<T>(game: string, key: string, fallback: T): Promise<T> {
    const cacheKey = `${game}:${key}`;
    const cached = this.cache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) return cached.value as T;

    const row = await this.prisma.gameConfig.findFirst({
      where: { game, key, effectiveFrom: { lte: new Date() } },
      orderBy: { effectiveFrom: 'desc' },
    });
    const value = row === null ? fallback : (row.value as T);

    this.cache.set(cacheKey, { value, expiresAt: Date.now() + GameConfigService.TTL_MS });
    return value;
  }

  invalidate(): void {
    this.cache.clear();
  }
}

import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CrashChain } from '@prisma/client';
import { randomSeed, sha256Hex, terminalHash } from '@gamezone/game-math';
import { PrismaService } from '../../prisma/prisma.service';

/** ~1,000,000 rounds is months of continuous play; the chain is replaced long before it runs out. */
export const DEFAULT_CHAIN_LENGTH = 1_000_000;
export const CHECKPOINT_INTERVAL = 1_000;

/**
 * Owns the crash hash chain.
 *
 * The chain is generated once, forwards, and played backwards, so hashing the round
 * currently in play reproduces the previous round's hash and no round can be swapped in
 * after the terminal hash is published.
 *
 * Keeping all million hashes would be 64MB of rows for no benefit. Only every
 * thousandth is stored; any round's hash is recovered by hashing forward from the nearest
 * checkpoint below it, which is at most 999 SHA-256 calls — well under a millisecond.
 */
@Injectable()
export class CrashChainService {
  private readonly logger = new Logger(CrashChainService.name);
  private cache = new Map<string, string>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  async active(): Promise<CrashChain | null> {
    return this.prisma.crashChain.findFirst({
      where: { retiredAt: null, cursor: { gte: 0 } },
      orderBy: { createdAt: 'desc' },
    });
  }

  /** Creates the chain if there is not already a usable one. Safe to call on every boot. */
  async ensureChain(length = DEFAULT_CHAIN_LENGTH): Promise<CrashChain> {
    const existing = await this.active();
    if (existing) return existing;

    const salt = this.config.getOrThrow<string>('crashSalt');
    const secret = randomSeed();
    this.logger.log(`Generating a crash chain of ${length.toLocaleString('en-US')} rounds`);

    const started = Date.now();
    const checkpoints: Array<{ index: number; hash: string }> = [];
    let current = sha256Hex(secret);
    let last = current;

    for (let i = 0; i < length; i += 1) {
      if (i % CHECKPOINT_INTERVAL === 0) checkpoints.push({ index: i, hash: current });
      last = current;
      current = sha256Hex(current);
    }

    // Rounds are played from the far end of the chain back towards index 0, so the first
    // round uses chain[length - 1] and the terminal hash is its SHA-256.
    const chain = await this.prisma.crashChain.create({
      data: {
        terminalHash: terminalHash([last]),
        salt,
        length,
        checkpointInterval: CHECKPOINT_INTERVAL,
        cursor: length - 1,
      },
    });

    for (let offset = 0; offset < checkpoints.length; offset += 5_000) {
      await this.prisma.crashChainCheckpoint.createMany({
        data: checkpoints
          .slice(offset, offset + 5_000)
          .map((checkpoint) => ({ ...checkpoint, chainId: chain.id })),
      });
    }

    this.logger.log(
      `Chain ${chain.id} ready in ${((Date.now() - started) / 1000).toFixed(1)}s, ` +
        `terminal hash ${chain.terminalHash}`,
    );
    return chain;
  }

  /** The hash at `index` in generation order, recovered from the nearest checkpoint. */
  async hashAt(chain: CrashChain, index: number): Promise<string> {
    const cacheKey = `${chain.id}:${index}`;
    const hit = this.cache.get(cacheKey);
    if (hit) return hit;

    const checkpointIndex = Math.floor(index / chain.checkpointInterval) * chain.checkpointInterval;
    const checkpoint = await this.prisma.crashChainCheckpoint.findUniqueOrThrow({
      where: { chainId_index: { chainId: chain.id, index: checkpointIndex } },
    });

    let hash = checkpoint.hash;
    for (let i = checkpointIndex; i < index; i += 1) hash = sha256Hex(hash);

    // Rounds are consumed in descending order, so only a short tail is ever re-read.
    if (this.cache.size > 256) this.cache.clear();
    this.cache.set(cacheKey, hash);
    return hash;
  }

  /** Takes the next round's hash and advances the cursor. Returns null when exhausted. */
  async takeNext(): Promise<{ chain: CrashChain; index: number; hash: string } | null> {
    const chain = await this.ensureChain();
    if (chain.cursor < 0) return null;

    const index = chain.cursor;
    const hash = await this.hashAt(chain, index);
    await this.prisma.crashChain.update({
      where: { id: chain.id },
      data: { cursor: index - 1 },
    });

    return { chain, index, hash };
  }

  /** What the fairness page publishes: the commitment made before any round was played. */
  async commitment(): Promise<{
    terminalHash: string;
    salt: string;
    roundsRemaining: number;
  } | null> {
    const chain = await this.active();
    if (!chain) return null;
    return {
      terminalHash: chain.terminalHash,
      salt: chain.salt,
      roundsRemaining: chain.cursor + 1,
    };
  }
}

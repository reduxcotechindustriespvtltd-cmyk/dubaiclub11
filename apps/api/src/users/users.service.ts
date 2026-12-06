import { Injectable, NotFoundException } from '@nestjs/common';
import { User } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { UpdateProfileDto } from './dto/profile.dto';

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async profile(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');
    return this.publicProfile(user);
  }

  async update(userId: string, dto: UpdateProfileDto) {
    const user = await this.prisma.user.update({ where: { id: userId }, data: dto });
    return this.publicProfile(user);
  }

  /**
   * One combined play history across every game, so a player sees everything in one list
   * rather than three. Each game keeps its own table, so this merges and sorts in memory;
   * the page size keeps that bounded.
   */
  async gameHistory(userId: string, take = 30) {
    const limit = Math.min(take, 100);

    const [colour, crash, originals] = await Promise.all([
      this.prisma.bet.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: limit,
        include: { round: { select: { period: true, result: true } } },
      }),
      this.prisma.crashBet.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: limit,
        include: { round: { select: { period: true, crashPoint: true } } },
      }),
      this.prisma.originalsBet.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: limit,
      }),
    ]);

    const rows = [
      ...colour.map((bet) => ({
        id: bet.id,
        game: 'colour',
        reference: bet.round.period,
        detail: `${bet.pick}${bet.round.result !== null ? ` · drew ${bet.round.result}` : ''}`,
        amount: bet.amount.toString(),
        payout: bet.payout.toString(),
        status: bet.status,
        createdAt: bet.createdAt,
      })),
      ...crash.map((bet) => ({
        id: bet.id,
        game: 'crash',
        reference: bet.round.period,
        detail: bet.cashedOutAt
          ? `cashed out ${bet.cashedOutAt}x`
          : `crashed at ${bet.round.crashPoint ?? '—'}x`,
        amount: bet.amount.toString(),
        payout: bet.payout.toString(),
        status: bet.status,
        createdAt: bet.createdAt,
      })),
      ...originals.map((bet) => ({
        id: bet.id,
        game: bet.game.toLowerCase(),
        reference: `nonce ${bet.nonce}`,
        detail: `${bet.multiplier}x`,
        amount: bet.amount.toString(),
        payout: bet.payout.toString(),
        status: bet.payout > 0n ? 'WON' : 'LOST',
        createdAt: bet.createdAt,
      })),
    ]
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, limit);

    return rows.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() }));
  }

  /** Totals a player can see about their own play. */
  async stats(userId: string) {
    const [staked, won, colour, crash, originals] = await Promise.all([
      this.prisma.ledgerEntry.aggregate({
        where: { userId, type: 'BET' },
        _sum: { amount: true },
      }),
      this.prisma.ledgerEntry.aggregate({
        where: { userId, type: 'WIN' },
        _sum: { amount: true },
      }),
      this.prisma.bet.count({ where: { userId } }),
      this.prisma.crashBet.count({ where: { userId } }),
      this.prisma.originalsBet.count({ where: { userId } }),
    ]);

    return {
      betsPlaced: colour + crash + originals,
      // BET entries are negative; report the amount staked as a positive number.
      RupeesStaked: (-(staked._sum.amount ?? 0n)).toString(),
      RupeesWon: (won._sum.amount ?? 0n).toString(),
    };
  }

  publicProfile(user: User) {
    return {
      id: user.id,
      username: user.username,
      displayName: user.displayName,
      avatarUrl: user.avatarUrl,
      email: user.email,
      emailVerified: user.emailVerified,
      balance: user.balance.toString(),
      referralCode: user.referralCode,
      soundEnabled: user.soundEnabled,
      vibrationEnabled: user.vibrationEnabled,
      createdAt: user.createdAt.toISOString(),
    };
  }
}

import { BadRequestException, Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import { LeaderboardService, type LeaderboardWindow } from './leaderboard.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Public } from '../common/decorators/public.decorator';
import { PublicCache } from '../common/cache-header.interceptor';

@Controller('leaderboard')
@UseGuards(JwtAuthGuard)
export class LeaderboardController {
  constructor(private readonly leaderboard: LeaderboardService) {}

  @Public()
  @PublicCache(30)
  @Get(':window')
  top(@Param('window') window: string, @Query('take') take?: string) {
    return this.leaderboard.top(parseWindow(window), take ? Number(take) : undefined);
  }

  @Get(':window/me')
  me(@CurrentUser() user: { id: string }, @Param('window') window: string) {
    return this.leaderboard.positionOf(user.id, parseWindow(window));
  }
}

function parseWindow(value: string): LeaderboardWindow {
  if (value !== 'daily' && value !== 'weekly') {
    throw new BadRequestException('Leaderboards are daily or weekly');
  }
  return value;
}

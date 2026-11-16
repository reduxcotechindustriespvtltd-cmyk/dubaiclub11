import { Controller, Get, HttpCode, Param, Post, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { MissionsService } from './missions.service';
import { ReferralsService } from './referrals.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';

@Controller()
@UseGuards(JwtAuthGuard)
export class MissionsController {
  constructor(
    private readonly missions: MissionsService,
    private readonly referrals: ReferralsService,
  ) {}

  @Get('missions')
  list(@CurrentUser() user: { id: string }) {
    return this.missions.list(user.id);
  }

  @Post('missions/:slug/claim')
  @HttpCode(200)
  @Throttle({ default: { limit: 30, ttl: 3_600_000 } })
  claim(@CurrentUser() user: { id: string }, @Param('slug') slug: string) {
    return this.missions.claim(user.id, slug);
  }

  @Get('referrals')
  referralSummary(@CurrentUser() user: { id: string }) {
    return this.referrals.summary(user.id);
  }
}

import { Controller, Get, Post, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { WheelService } from './wheel.service';

@Controller('wheel')
@UseGuards(JwtAuthGuard)
export class WheelController {
  constructor(private readonly wheel: WheelService) {}

  @Get()
  state(@CurrentUser() user: { id: string }) {
    return this.wheel.state(user.id);
  }

  // A spin is cheap to serve but credits Rupees; rate-limited like any other reward.
  @Post('spin')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  spin(@CurrentUser() user: { id: string }) {
    return this.wheel.spin(user.id);
  }
}

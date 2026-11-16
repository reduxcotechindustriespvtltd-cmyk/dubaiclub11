import { Body, Controller, Get, Patch, Query, UseGuards } from '@nestjs/common';
import { UsersService } from './users.service';
import { UpdateProfileDto } from './dto/profile.dto';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';

@Controller('me')
@UseGuards(JwtAuthGuard)
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  profile(@CurrentUser() user: { id: string }) {
    return this.users.profile(user.id);
  }

  @Patch()
  update(@CurrentUser() user: { id: string }, @Body() dto: UpdateProfileDto) {
    return this.users.update(user.id, dto);
  }

  @Get('history')
  history(@CurrentUser() user: { id: string }, @Query('take') take?: string) {
    return this.users.gameHistory(user.id, take ? Number(take) : undefined);
  }

  @Get('stats')
  stats(@CurrentUser() user: { id: string }) {
    return this.users.stats(user.id);
  }
}

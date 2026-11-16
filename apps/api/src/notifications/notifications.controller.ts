import { Body, Controller, Delete, Get, HttpCode, Param, Post, Query, UseGuards } from '@nestjs/common';
import { NotificationsService } from './notifications.service';
import { RegisterPushTokenDto } from './dto/notifications.dto';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';

@Controller('notifications')
@UseGuards(JwtAuthGuard)
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  list(@CurrentUser() user: { id: string }, @Query('take') take?: string) {
    return this.notifications.list(user.id, take ? Number(take) : undefined);
  }

  @Get('unread-count')
  async unread(@CurrentUser() user: { id: string }) {
    return { count: await this.notifications.unreadCount(user.id) };
  }

  @Post(':id/read')
  @HttpCode(204)
  read(@CurrentUser() user: { id: string }, @Param('id') id: string) {
    return this.notifications.markRead(user.id, id);
  }

  @Post('read-all')
  @HttpCode(204)
  readAll(@CurrentUser() user: { id: string }) {
    return this.notifications.markAllRead(user.id);
  }

  @Post('push-token')
  @HttpCode(204)
  register(@CurrentUser() user: { id: string }, @Body() dto: RegisterPushTokenDto) {
    return this.notifications.registerToken(user.id, dto.token, dto.platform);
  }

  @Delete('push-token/:token')
  @HttpCode(204)
  remove(@Param('token') token: string) {
    return this.notifications.removeToken(token);
  }
}

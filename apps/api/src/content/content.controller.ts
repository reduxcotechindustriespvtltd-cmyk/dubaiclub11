import { Body, Controller, Get, Param, Post, Req, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { COIN_NOTICE } from '@gamezone/shared';
import { ContentService } from './content.service';
import { SupportTicketDto } from './dto/support.dto';
import { Public } from '../common/decorators/public.decorator';
import { JwtAuthGuard, type AuthenticatedRequest } from '../common/guards/jwt-auth.guard';

@Controller('content')
@UseGuards(JwtAuthGuard)
export class ContentController {
  constructor(private readonly content: ContentService) {}

  @Public()
  @Get('games')
  games() {
    return this.content.games();
  }

  @Public()
  @Get('banners')
  banners() {
    return this.content.banners();
  }

  @Public()
  @Get('announcements')
  announcements() {
    return this.content.announcements();
  }

  @Public()
  @Get('faq')
  faq() {
    return this.content.faq();
  }

  @Public()
  @Get('notice')
  notice() {
    return { notice: COIN_NOTICE };
  }

  @Public()
  @Get('pages/:slug')
  page(@Param('slug') slug: string) {
    return this.content.page(slug);
  }

  @Public()
  @Post('support')
  @Throttle({ default: { limit: 5, ttl: 3_600_000 } })
  support(@Body() dto: SupportTicketDto, @Req() req: AuthenticatedRequest) {
    return this.content.createTicket({ ...dto, userId: req.user?.id });
  }
}

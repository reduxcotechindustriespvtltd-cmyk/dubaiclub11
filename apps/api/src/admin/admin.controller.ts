import {
  Body,
  Controller,
  Delete,
  NotFoundException,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AdminRole } from '@prisma/client';
import { AdminAuthService } from './admin-auth.service';
import { AdminService } from './admin.service';
import { CatalogueAdminService } from './catalogue-admin.service';
import { AuditService, type AuditContext } from './audit.service';
import { ContentService } from '../content/content.service';
import { NotificationsService } from '../notifications/notifications.service';
import { ReferralsService } from '../missions/referrals.service';
import { AdminGuard, AllowDuringEnrolment, RequireRole, type AdminRequest } from './admin.guard';
import {
  AdjustCoinsDto,
  AdminLoginDto,
  AnnouncementDto,
  BannerDto,
  BlockUserDto,
  CatalogueGameDto,
  PageDto,
  PushCampaignDto,
  SetConfigDto,
  ReorderGamesDto,
  SetEconomyDto,
  TotpCodeDto,
  UpdateGameDto,
  VendorDto,
} from './dto/admin.dto';
import { Public } from '../common/decorators/public.decorator';
import { PrismaService } from '../prisma/prisma.service';

function contextOf(req: AdminRequest): AuditContext {
  return {
    adminId: req.admin?.id ?? null,
    ip: req.ip,
    userAgent: req.get('user-agent') ?? undefined,
  };
}

function range(from?: string, to?: string) {
  const end = to ? new Date(to) : new Date();
  const start = from ? new Date(from) : new Date(end.getTime() - 7 * 86_400_000);
  return { from: start, to: end };
}

/** Sign-in is the only unguarded admin route. */
@Controller('admin/auth')
export class AdminAuthController {
  constructor(private readonly auth: AdminAuthService) {}

  @Public()
  @Post('login')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 900_000 } })
  login(@Body() dto: AdminLoginDto, @Req() req: AdminRequest) {
    return this.auth.login(dto.email, dto.password, dto.totpCode, {
      ip: req.ip,
      userAgent: req.get('user-agent') ?? undefined,
    });
  }

  @UseGuards(AdminGuard)
  @AllowDuringEnrolment()
  @Post('totp/begin')
  @HttpCode(200)
  begin(@Req() req: AdminRequest) {
    return this.auth.beginEnrolment(req.admin.id);
  }

  @UseGuards(AdminGuard)
  @AllowDuringEnrolment()
  @Post('totp/confirm')
  @HttpCode(200)
  confirm(@Req() req: AdminRequest, @Body() dto: TotpCodeDto) {
    return this.auth.confirmEnrolment(req.admin.id, dto.code, {
      ip: req.ip,
      userAgent: req.get('user-agent') ?? undefined,
    });
  }

  @UseGuards(AdminGuard)
  @Get('me')
  me(@Req() req: AdminRequest) {
    return req.admin;
  }
}

@Controller('admin')
@UseGuards(AdminGuard)
export class AdminController {
  constructor(
    private readonly admin: AdminService,
    private readonly catalogue: CatalogueAdminService,
    private readonly audit: AuditService,
    private readonly content: ContentService,
    private readonly notifications: NotificationsService,
    private readonly referrals: ReferralsService,
    private readonly prisma: PrismaService,
  ) {}

  // --- Dashboard ----------------------------------------------------------

  @Get('dashboard')
  dashboard(@Query('from') from?: string, @Query('to') to?: string) {
    const window = range(from, to);
    return this.admin.dashboard(window.from, window.to);
  }

  @Get('dashboard/series')
  dailySeries(@Query('from') from?: string, @Query('to') to?: string) {
    const window = range(from, to);
    return this.admin.dailySeries(window.from, window.to);
  }

  @Get('dashboard/games')
  gameTotals(@Query('from') from?: string, @Query('to') to?: string) {
    const window = range(from, to);
    return this.admin.perGameTotals(window.from, window.to);
  }

  // --- Players ------------------------------------------------------------

  @Get('users')
  users(
    @Query('q') q?: string,
    @Query('take') take?: string,
    @Query('cursor') cursor?: string,
  ) {
    return this.admin.searchUsers(q, take ? Number(take) : undefined, cursor);
  }

  @Get('users/:id')
  user(@Param('id') id: string) {
    return this.admin.userDetail(id);
  }

  @Get('users/:id/ledger')
  userLedger(@Param('id') id: string, @Query('cursor') cursor?: string) {
    return this.admin.userLedger(id, 100, cursor);
  }

  @Patch('users/:id/block')
  @RequireRole(AdminRole.SUPPORT)
  block(@Param('id') id: string, @Body() dto: BlockUserDto, @Req() req: AdminRequest) {
    return this.admin.setBlocked(id, dto, contextOf(req));
  }

  @Post('users/:id/coins')
  @HttpCode(200)
  @RequireRole(AdminRole.SUPPORT)
  adjust(@Param('id') id: string, @Body() dto: AdjustCoinsDto, @Req() req: AdminRequest) {
    return this.admin.adjustCoins(id, dto, contextOf(req));
  }

  @Get('abuse/multi-accounts')
  multiAccounts() {
    return this.referrals.suspectedMultiAccounts();
  }

  // --- Games and configuration -------------------------------------------

  @Get('games')
  games() {
    return this.admin.games();
  }

  // --- Catalogue: vendors and the games shown in the lobby ------------------

  @Get('catalogue/vendors')
  vendors() {
    return this.catalogue.vendors();
  }

  @Post('catalogue/vendors')
  @RequireRole(AdminRole.OPERATOR)
  upsertVendor(@Body() dto: VendorDto, @Req() req: AdminRequest) {
    return this.catalogue.upsertVendor(dto, contextOf(req));
  }

  @Delete('catalogue/vendors/:code')
  @RequireRole(AdminRole.OPERATOR)
  deleteVendor(@Param('code') code: string, @Req() req: AdminRequest) {
    return this.catalogue.deleteVendor(code, contextOf(req));
  }

  @Get('catalogue/games')
  catalogueGames() {
    return this.catalogue.games();
  }

  @Post('catalogue/games')
  @RequireRole(AdminRole.OPERATOR)
  upsertCatalogueGame(@Body() dto: CatalogueGameDto, @Req() req: AdminRequest) {
    return this.catalogue.upsertGame(dto, contextOf(req));
  }

  @Post('catalogue/games/reorder')
  @RequireRole(AdminRole.OPERATOR)
  reorderCatalogueGames(@Body() dto: ReorderGamesDto, @Req() req: AdminRequest) {
    return this.catalogue.reorderGames(dto.slugs, contextOf(req));
  }

  @Delete('catalogue/games/:slug')
  @RequireRole(AdminRole.OPERATOR)
  deleteCatalogueGame(@Param('slug') slug: string, @Req() req: AdminRequest) {
    return this.catalogue.deleteGame(slug, contextOf(req));
  }

  @Patch('games/:slug')
  @RequireRole(AdminRole.OPERATOR)
  updateGame(
    @Param('slug') slug: string,
    @Body() dto: UpdateGameDto,
    @Req() req: AdminRequest,
  ) {
    return this.admin.updateGame(slug, dto, contextOf(req));
  }

  @Post('config')
  @HttpCode(200)
  @RequireRole(AdminRole.OPERATOR)
  setConfig(@Body() dto: SetConfigDto, @Req() req: AdminRequest) {
    return this.admin.setConfig(dto, contextOf(req));
  }

  @Get('config/:game/:key')
  configHistory(@Param('game') game: string, @Param('key') key: string) {
    return this.admin.configHistory(game, key);
  }

  @Post('economy')
  @HttpCode(200)
  @RequireRole(AdminRole.OPERATOR)
  setEconomy(@Body() dto: SetEconomyDto, @Req() req: AdminRequest) {
    return this.admin.setEconomy(dto, contextOf(req));
  }

  // --- Rounds -------------------------------------------------------------

  @Get('rounds/colour')
  colourRounds(@Query('mode') mode?: string, @Query('cursor') cursor?: string) {
    return this.admin.rounds({ mode, cursor });
  }

  @Get('rounds/crash')
  crashRounds(@Query('take') take?: string) {
    return this.admin.crashRounds(take ? Number(take) : undefined);
  }

  // --- Ledger health ------------------------------------------------------

  @Get('ledger/checks')
  ledgerChecks(@Query('resolved') resolved?: string) {
    return this.admin.ledgerChecks(resolved === 'true');
  }

  @Post('ledger/reconcile')
  @HttpCode(200)
  @RequireRole(AdminRole.OPERATOR)
  reconcile(@Req() req: AdminRequest) {
    return this.admin.runReconciliation(contextOf(req));
  }

  // --- Content ------------------------------------------------------------

  @Get('content/banners')
  banners() {
    return this.prisma.banner.findMany({ orderBy: { displayOrder: 'asc' } });
  }

  @Post('content/banners')
  @HttpCode(200)
  @RequireRole(AdminRole.OPERATOR)
  async createBanner(@Body() dto: BannerDto, @Req() req: AdminRequest) {
    const banner = await this.prisma.banner.create({ data: dto });
    await this.audit.record({
      ...contextOf(req),
      action: 'banner.create',
      entityType: 'Banner',
      entityId: banner.id,
      after: banner,
    });
    return banner;
  }

  @Patch('content/banners/:id')
  @RequireRole(AdminRole.OPERATOR)
  async updateBanner(
    @Param('id') id: string,
    @Body() dto: BannerDto,
    @Req() req: AdminRequest,
  ) {
    const before = await this.prisma.banner.findUnique({ where: { id } });
    if (!before) throw new NotFoundException('No banner with that id');

    const banner = await this.prisma.banner.update({ where: { id }, data: dto });
    await this.audit.record({
      ...contextOf(req),
      action: 'content.banner.updated',
      entityType: 'Banner',
      entityId: banner.id,
      before,
      after: banner,
    });
    return banner;
  }

  @Delete('content/banners/:id')
  @RequireRole(AdminRole.OPERATOR)
  @HttpCode(204)
  async deleteBanner(@Param('id') id: string, @Req() req: AdminRequest): Promise<void> {
    const before = await this.prisma.banner.findUnique({ where: { id } });
    if (!before) throw new NotFoundException('No banner with that id');

    await this.prisma.banner.delete({ where: { id } });
    await this.audit.record({
      ...contextOf(req),
      action: 'content.banner.deleted',
      entityType: 'Banner',
      entityId: id,
      before,
      after: null,
    });
  }

  @Post('content/announcements')
  @HttpCode(200)
  @RequireRole(AdminRole.OPERATOR)
  async createAnnouncement(@Body() dto: AnnouncementDto, @Req() req: AdminRequest) {
    const announcement = await this.prisma.announcement.create({ data: dto });
    await this.audit.record({
      ...contextOf(req),
      action: 'announcement.create',
      entityType: 'Announcement',
      entityId: announcement.id,
      after: announcement,
    });
    return announcement;
  }

  @Post('content/pages')
  @HttpCode(200)
  @RequireRole(AdminRole.OPERATOR)
  async upsertPage(@Body() dto: PageDto, @Req() req: AdminRequest) {
    const before = await this.prisma.page.findUnique({ where: { slug: dto.slug } });
    const page = await this.prisma.page.upsert({
      where: { slug: dto.slug },
      update: dto,
      create: dto,
    });
    await this.audit.record({
      ...contextOf(req),
      action: before ? 'page.update' : 'page.create',
      entityType: 'Page',
      entityId: page.slug,
      before,
      after: page,
    });
    return page;
  }

  @Get('content/support')
  support() {
    return this.prisma.supportTicket.findMany({
      orderBy: [{ handledAt: 'asc' }, { createdAt: 'desc' }],
      take: 100,
    });
  }

  // --- Notifications ------------------------------------------------------

  @Post('notifications')
  @HttpCode(200)
  @RequireRole(AdminRole.OPERATOR)
  async notify(@Body() dto: PushCampaignDto, @Req() req: AdminRequest) {
    const result = await this.notifications.publish({
      userId: dto.userId ?? null,
      title: dto.title,
      body: dto.body,
      linkUrl: dto.linkUrl,
      push: dto.push ?? false,
    });
    await this.audit.record({
      ...contextOf(req),
      action: 'notification.send',
      entityType: 'Notification',
      entityId: result.id,
      after: { ...dto, delivered: result.delivered, pushConfigured: result.pushConfigured },
    });
    return result;
  }

  // --- Audit --------------------------------------------------------------

  @Get('audit')
  auditLog(
    @Query('entityType') entityType?: string,
    @Query('entityId') entityId?: string,
    @Query('action') action?: string,
    @Query('adminId') adminId?: string,
    @Query('cursor') cursor?: string,
  ) {
    return this.audit.list({ entityType, entityId, action, adminId, cursor });
  }
}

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
import { AlertsService } from './alerts.service';
import { AdminService } from './admin.service';
import { AdminTeamService } from './admin-team.service';
import { CatalogueAdminService } from './catalogue-admin.service';
import { AuditService, type AuditContext } from './audit.service';
import { ContentService } from '../content/content.service';
import { NotificationsService } from '../notifications/notifications.service';
import { ReferralsService } from '../missions/referrals.service';
import { AdminGuard, AllowDuringEnrolment, RequireRole, type AdminRequest } from './admin.guard';
import {
  AdjustRupeesDto,
  AdminLoginDto,
  AdminReasonDto,
  AnnouncementDto,
  BannerDto,
  BlockUserDto,
  CatalogueGameDto,
  ChangeAdminPasswordDto,
  InviteAdminDto,
  SetAdminDisabledDto,
  SetAdminRoleDto,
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
    private readonly alertsService: AlertsService,
    private readonly catalogue: CatalogueAdminService,
    private readonly audit: AuditService,
    private readonly content: ContentService,
    private readonly notifications: NotificationsService,
    private readonly referrals: ReferralsService,
    private readonly team: AdminTeamService,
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
  users(@Query('q') q?: string, @Query('take') take?: string, @Query('cursor') cursor?: string) {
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

  /**
   * Accounts worth a look, computed from the records rather than stored.
   *
   * Leads, not findings. Some will be innocent — an address is shared by a household as
   * readily as by one person with five accounts — so each carries the figures it was
   * raised on and the decision stays with whoever reads it.
   */
  @Get('alerts')
  @RequireRole(AdminRole.SUPPORT)
  alerts() {
    return this.alertsService.list();
  }

  @Patch('users/:id/block')
  @RequireRole(AdminRole.SUPPORT)
  block(@Param('id') id: string, @Body() dto: BlockUserDto, @Req() req: AdminRequest) {
    return this.admin.setBlocked(id, dto, contextOf(req));
  }

  @Post('users/:id/Rupees')
  @HttpCode(200)
  @RequireRole(AdminRole.SUPPORT)
  adjust(@Param('id') id: string, @Body() dto: AdjustRupeesDto, @Req() req: AdminRequest) {
    return this.admin.adjustRupees(id, dto, contextOf(req));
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
  updateGame(@Param('slug') slug: string, @Body() dto: UpdateGameDto, @Req() req: AdminRequest) {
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
  async updateBanner(@Param('id') id: string, @Body() dto: BannerDto, @Req() req: AdminRequest) {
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

  // --- Team ---------------------------------------------------------------
  //
  // Owner-only, because these routes decide who else can do anything. The service
  // keeps the last active owner from being disabled or demoted, so this cannot be
  // used to lock the whole organisation out.

  @Get('team')
  @RequireRole(AdminRole.OWNER)
  teamList() {
    return this.team.list();
  }

  @Post('team')
  @RequireRole(AdminRole.OWNER)
  invite(@Req() req: AdminRequest, @Body() dto: InviteAdminDto) {
    return this.team.invite(dto, contextOf(req));
  }

  @Patch('team/:id/role')
  @RequireRole(AdminRole.OWNER)
  setRole(@Req() req: AdminRequest, @Param('id') id: string, @Body() dto: SetAdminRoleDto) {
    return this.team.setRole(id, AdminRole[dto.role], dto.reason, contextOf(req));
  }

  @Patch('team/:id/disabled')
  @RequireRole(AdminRole.OWNER)
  setDisabled(@Req() req: AdminRequest, @Param('id') id: string, @Body() dto: SetAdminDisabledDto) {
    return this.team.setDisabled(id, dto.disabled, dto.reason, contextOf(req));
  }

  @Post('team/:id/revoke-sessions')
  @RequireRole(AdminRole.OWNER)
  @HttpCode(200)
  revokeSessions(@Req() req: AdminRequest, @Param('id') id: string, @Body() dto: AdminReasonDto) {
    return this.team.revokeSessions(id, dto.reason, contextOf(req));
  }

  @Post('team/:id/reset-password')
  @RequireRole(AdminRole.OWNER)
  @HttpCode(200)
  resetPassword(@Req() req: AdminRequest, @Param('id') id: string, @Body() dto: AdminReasonDto) {
    return this.team.resetPassword(id, dto.reason, contextOf(req));
  }

  @Post('team/:id/reset-totp')
  @RequireRole(AdminRole.OWNER)
  @HttpCode(200)
  resetTotp(@Req() req: AdminRequest, @Param('id') id: string, @Body() dto: AdminReasonDto) {
    return this.team.resetTotp(id, dto.reason, contextOf(req));
  }

  // --- Your own account ---------------------------------------------------

  /** Any signed-in admin, whatever their role: this only touches themselves. */
  @Post('me/password')
  @HttpCode(200)
  changePassword(@Req() req: AdminRequest, @Body() dto: ChangeAdminPasswordDto) {
    return this.team.changeOwnPassword(
      req.admin.id,
      dto.currentPassword,
      dto.newPassword,
      contextOf(req),
    );
  }

  @Post('me/revoke-sessions')
  @HttpCode(200)
  revokeOwnSessions(@Req() req: AdminRequest) {
    return this.team.revokeSessions(req.admin.id, 'Signed out of every session', contextOf(req));
  }
}

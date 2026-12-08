import { Module } from '@nestjs/common';
import { AdminAuthController, AdminController } from './admin.controller';
import { AdminAuthService } from './admin-auth.service';
import { AdminService } from './admin.service';
import { AdminTeamService } from './admin-team.service';
import { CatalogueAdminService } from './catalogue-admin.service';
import { AlertsService } from './alerts.service';
import { AuditService } from './audit.service';
import { AdminGuard } from './admin.guard';
import { ReportsController } from './reports.controller';
import { ReportsService } from './reports.service';
import { WalletModule } from '../wallet/wallet.module';
import { ContentModule } from '../content/content.module';
import { MissionsModule } from '../missions/missions.module';
import { GameConfigService } from '../games/game-config.service';

@Module({
  imports: [WalletModule, ContentModule, MissionsModule],
  controllers: [AdminAuthController, AdminController, ReportsController],
  providers: [
    AdminAuthService,
    AdminService,
    AlertsService,
    AdminTeamService,
    CatalogueAdminService,
    AuditService,
    AdminGuard,
    ReportsService,
    GameConfigService,
  ],
  exports: [AuditService],
})
export class AdminModule {}

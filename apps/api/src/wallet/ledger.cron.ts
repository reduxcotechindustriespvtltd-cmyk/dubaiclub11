import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron, CronExpression } from '@nestjs/schedule';
import { LedgerService } from './ledger.service';
import { NotificationsService } from '../notifications/notifications.service';

/**
 * Nightly check that every cached balance still equals the sum of that player's ledger.
 *
 * It reports; it never silently "fixes" a balance. A mismatch means something wrote a
 * balance outside the ledger service, and quietly overwriting the evidence would destroy
 * the only trail back to the cause. Corrections are made deliberately by an admin, as
 * ADMIN_ADJUST entries with a reason.
 *
 * Runs only in the scheduler process, so replicas do not duplicate the scan.
 */
@Injectable()
export class LedgerCron {
  private readonly logger = new Logger(LedgerCron.name);

  constructor(
    private readonly ledger: LedgerService,
    private readonly config: ConfigService,
    private readonly notifications: NotificationsService,
  ) {}

  @Cron(CronExpression.EVERY_DAY_AT_3AM)
  async reconcile(): Promise<void> {
    if (!this.config.get<boolean>('runScheduler')) return;

    const started = Date.now();
    const mismatches = await this.ledger.reconcile();
    const seconds = ((Date.now() - started) / 1000).toFixed(1);

    if (mismatches.length === 0) {
      this.logger.log(`Ledger reconciliation clean in ${seconds}s`);
      return;
    }

    this.logger.error(
      `Ledger reconciliation found ${mismatches.length} mismatch(es) in ${seconds}s`,
    );
    await this.notifications.publish({
      userId: null,
      title: 'Ledger mismatch detected',
      body: `${mismatches.length} account(s) have a cached balance that disagrees with their ledger. Check the admin dashboard.`,
      linkUrl: '/ledger-checks',
    });
  }
}

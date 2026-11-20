import { Injectable, Logger } from '@nestjs/common';
import { ThrottlerGuard, ThrottlerException } from '@nestjs/throttler';
import type { ExecutionContext } from '@nestjs/common';

/**
 * The normal throttler, with one escape hatch for end-to-end runs.
 *
 * The suite registers far more accounts per hour than a real person ever would, which the
 * production limits correctly refuse. THROTTLE_DISABLED=true turns the limits off — but
 * only outside production, so setting it on a live server does nothing. A switch that
 * could silently disable rate limiting in production would be worse than the problem.
 */
@Injectable()
export class AppThrottlerGuard extends ThrottlerGuard {
  private readonly log = new Logger(AppThrottlerGuard.name);
  private warned = false;

  protected async shouldSkip(_context: ExecutionContext): Promise<boolean> {
    if (process.env.THROTTLE_DISABLED !== 'true') return false;

    if (process.env.NODE_ENV === 'production') {
      if (!this.warned) {
        this.warned = true;
        this.log.error(
          'THROTTLE_DISABLED is set in production and is being ignored. Remove it.',
        );
      }
      return false;
    }

    if (!this.warned) {
      this.warned = true;
      this.log.warn('Rate limiting is disabled (THROTTLE_DISABLED=true)');
    }
    return true;
  }

  /**
   * The default reads "ThrottlerException: Too Many Requests", which is a framework
   * class name in front of somebody who was only trying to sign in. Say what happened
   * and what to do instead.
   */
  protected throwThrottlingException(): Promise<void> {
    throw new ThrottlerException(
      'Too many attempts from this connection. Wait a few minutes and try again.',
    );
  }
}

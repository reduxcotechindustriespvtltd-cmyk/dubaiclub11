import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AdminRole, DepositStatus } from '@prisma/client';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { AdminGuard, RequireRole, type AdminRequest } from '../admin/admin.guard';
import type { AuditContext } from '../admin/audit.service';
import { DepositsService } from './deposits.service';
import { ClaimDepositDto, ReviewDepositsDto, DeclineDepositDto } from './dto/deposits.dto';

function contextOf(req: AdminRequest): AuditContext {
  return {
    adminId: req.admin?.id ?? null,
    ip: req.ip,
    userAgent: req.get('user-agent') ?? undefined,
  };
}

/**
 * What a player can do with a deposit: say they have paid, and look at what they said.
 *
 * There is deliberately nothing here that credits Rupees. The only path to a balance is
 * an operator approving a claim, in the admin controller below.
 */
@Controller('deposits')
@UseGuards(JwtAuthGuard)
export class DepositsController {
  constructor(private readonly deposits: DepositsService) {}

  /**
   * Submits a payment reference.
   *
   * Rate-limited hard: a reference is twelve digits, and without a limit this endpoint
   * would be a way to find somebody else's by trying.
   */
  @Post()
  @HttpCode(201)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  claim(@CurrentUser() user: { id: string }, @Body() dto: ClaimDepositDto) {
    return this.deposits.claim(user.id, {
      amount: Number(dto.amount),
      utr: dto.utr,
      orderId: dto.orderId,
    });
  }

  /** The player's own claims, with the reason for any that were declined. */
  @Get('mine')
  mine(@CurrentUser() user: { id: string }, @Query('take') take?: string) {
    return this.deposits.mine(user.id, take ? Number(take) : undefined);
  }
}

/**
 * The review queue.
 *
 * Behind the admin guard and its mandatory second factor, like everything else that can
 * move Rupees. Approving is the only action on this platform that credits a balance from
 * outside the games, so it is restricted to an operator rather than support.
 */
@Controller('admin/deposits')
@UseGuards(AdminGuard)
export class AdminDepositsController {
  constructor(private readonly deposits: DepositsService) {}

  @Get()
  @RequireRole(AdminRole.SUPPORT)
  list(
    @Query('status') status?: DepositStatus,
    @Query('q') q?: string,
    @Query('take') take?: string,
  ) {
    return this.deposits.list({
      status: status && status in DepositStatus ? status : undefined,
      q,
      take: take ? Number(take) : undefined,
    });
  }

  /** Totals per tab, so the queue can show how many are waiting. */
  @Get('counts')
  @RequireRole(AdminRole.SUPPORT)
  counts() {
    return this.deposits.counts();
  }

  @Post(':id/approve')
  @HttpCode(200)
  @RequireRole(AdminRole.OPERATOR)
  approve(@Req() req: AdminRequest, @Param('id') id: string) {
    return this.deposits.approve(id, contextOf(req));
  }

  @Post(':id/decline')
  @HttpCode(200)
  @RequireRole(AdminRole.OPERATOR)
  decline(@Req() req: AdminRequest, @Param('id') id: string, @Body() dto: DeclineDepositDto) {
    return this.deposits.decline(id, dto.reason, contextOf(req));
  }

  /** Several at once. Each is reviewed separately; the response says which failed. */
  @Post('review')
  @HttpCode(200)
  @RequireRole(AdminRole.OPERATOR)
  review(@Req() req: AdminRequest, @Body() dto: ReviewDepositsDto) {
    return this.deposits.review(dto.ids, dto.action, dto.reason, contextOf(req));
  }
}

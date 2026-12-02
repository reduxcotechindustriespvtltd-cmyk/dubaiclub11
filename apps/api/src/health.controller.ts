import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { PrismaService } from './prisma/prisma.service';
import { RedisService } from './common/redis/redis.service';
import { Public } from './common/decorators/public.decorator';

/**
 * What a load balancer asks before sending traffic to this instance.
 *
 * The database is a hard requirement: an instance that cannot read it can serve nothing,
 * so it reports itself unhealthy and is taken out of the rotation. Valkey is not —
 * without it the caches miss and rate limits count per instance, which is degraded but
 * entirely serviceable, so its state is reported rather than fatal.
 */
@Controller('health')
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  @Public()
  @Get()
  async check() {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
    } catch {
      throw new ServiceUnavailableException({ status: 'down', database: false });
    }

    return {
      status: 'ok',
      database: true,
      cache: this.redis.ready,
      time: new Date().toISOString(),
    };
  }
}

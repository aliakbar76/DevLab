import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Public } from '../auth/public.decorator';
import { PrismaService } from '../prisma/prisma.service';
import { SkipRateLimit } from '../rate-limit/rate-limit.decorators';
import { RedisService } from '../redis/redis.service';

@ApiTags('health')
@SkipRateLimit()
@Controller('health')
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  @Public()
  @Get()
  async check() {
    await this.prisma.$queryRaw`SELECT 1`;
    return { status: 'ok' as const };
  }

  @Public()
  @Get('live')
  live() {
    return { status: 'ok' as const };
  }

  @Public()
  @Get('ready')
  async ready() {
    const [database, redis] = await Promise.all([
      this.prisma.$queryRaw`SELECT 1`.then(
        () => true,
        () => false,
      ),
      this.redis.ping(),
    ]);
    const checks = {
      database: database ? 'up' : 'down',
      redis: redis ? 'up' : 'down',
    };
    if (!database || !redis) {
      throw new ServiceUnavailableException({ status: 'unavailable', checks });
    }
    return { status: 'ok' as const, checks };
  }
}

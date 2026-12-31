import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { Public } from '../auth/public.decorator';
import { ApiHealthUnavailable, ApiInternalError } from '../openapi/api-responses';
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
  @ApiOkResponse({
    description: 'Process is up and the database ping succeeded',
    schema: {
      type: 'object',
      required: ['status'],
      properties: { status: { type: 'string', enum: ['ok'] } },
    },
  })
  @ApiHealthUnavailable('Database ping failed')
  @ApiInternalError()
  async check() {
    const database = await this.pingDatabase();
    if (!database) {
      throw new ServiceUnavailableException({
        status: 'unavailable',
        checks: { database: 'down' },
      });
    }
    return { status: 'ok' as const };
  }

  @Public()
  @Get('live')
  @ApiOkResponse({
    description: 'Process is running. Dependency checks are not included.',
    schema: {
      type: 'object',
      required: ['status'],
      properties: { status: { type: 'string', enum: ['ok'] } },
    },
  })
  live() {
    return { status: 'ok' as const };
  }

  @Public()
  @Get('ready')
  @ApiOkResponse({
    description: 'Postgres and Redis are both reachable',
    schema: {
      type: 'object',
      required: ['status', 'checks'],
      properties: {
        status: { type: 'string', enum: ['ok'] },
        checks: {
          type: 'object',
          properties: {
            database: { type: 'string', enum: ['up', 'down'] },
            redis: { type: 'string', enum: ['up', 'down'] },
          },
        },
      },
    },
  })
  @ApiHealthUnavailable('Postgres or Redis is unavailable')
  async ready() {
    const [database, redis] = await Promise.all([this.pingDatabase(), this.redis.ping()]);
    const checks = {
      database: database ? 'up' : 'down',
      redis: redis ? 'up' : 'down',
    };
    if (!database || !redis) {
      throw new ServiceUnavailableException({ status: 'unavailable', checks });
    }
    return { status: 'ok' as const, checks };
  }

  private async pingDatabase(): Promise<boolean> {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return true;
    } catch {
      return false;
    }
  }
}

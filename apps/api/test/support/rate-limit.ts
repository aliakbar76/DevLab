import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { RateLimitKeyFactory } from '../../src/rate-limit/rate-limit-key.factory';
import { RedisService } from '../../src/redis/redis.service';

export async function rateLimitKeys(app: NestFastifyApplication): Promise<string[]> {
  const { namespace } = app.get(RateLimitKeyFactory);
  const client = app.get(RedisService).client;
  const keys: string[] = [];
  let cursor = '0';
  do {
    const [next, batch] = await client.scan(cursor, 'MATCH', `${namespace}:*`, 'COUNT', 500);
    cursor = next;
    keys.push(...batch);
  } while (cursor !== '0');
  return keys;
}

/** Clears only the current test namespace. */
export async function clearRateLimits(app: NestFastifyApplication): Promise<void> {
  const keys = await rateLimitKeys(app);
  if (keys.length > 0) {
    await app.get(RedisService).client.unlink(...keys);
  }
}

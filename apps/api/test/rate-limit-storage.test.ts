import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { applyAuthTestEnv } from '../src/auth/test-env';
import { RedisRateLimitStorage } from '../src/rate-limit/redis-rate-limit.storage';
import { RedisService } from '../src/redis/redis.service';

describe('Sliding Window Log storage', () => {
  let redis: RedisService;
  let storage: RedisRateLimitStorage;
  const prefix = `storage-${randomUUID().slice(0, 8)}`;
  const key = () => `${prefix}:${randomUUID()}`;

  beforeAll(async () => {
    applyAuthTestEnv();
    redis = new RedisService();
    await redis.onModuleInit();
    storage = new RedisRateLimitStorage(redis);
  });

  afterAll(async () => {
    await redis.onModuleDestroy();
  });

  async function consume(bucket: string, limit: number, windowMs: number) {
    const [decision] = await storage.consume([{ key: bucket, limit, windowMs }]);
    return decision!;
  }

  async function redisNow() {
    const [seconds, micros] = await redis.client.time();
    return Number(seconds) * 1000 + Math.floor(Number(micros) / 1000);
  }

  it('reports initial and remaining quotas', async () => {
    const bucket = key();
    const first = await consume(bucket, 3, 10_000);
    expect(first).toMatchObject({ allowed: true, limit: 3, remaining: 2, retryAfterMs: 0 });
    expect((await consume(bucket, 3, 10_000)).remaining).toBe(1);
    expect((await consume(bucket, 3, 10_000)).remaining).toBe(0);
    const blocked = await consume(bucket, 3, 10_000);
    expect(blocked).toMatchObject({ allowed: false, remaining: 0, resetAt: first.resetAt });
    expect(blocked.retryAfterMs).toBeGreaterThan(0);
    expect(blocked.retryAfterMs).toBeLessThanOrEqual(10_000);
  });

  it('releases capacity as entries slide out of the window', async () => {
    const bucket = key();
    const now = await redisNow();
    await redis.client.zadd(bucket, now - 9_000, 'old', now - 1_000, 'new');
    const blocked = await consume(bucket, 2, 10_000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterMs).toBeLessThanOrEqual(1_000);

    await redis.client.zadd(bucket, now - 10_001, 'old');
    const admitted = await consume(bucket, 2, 10_000);
    expect(admitted).toMatchObject({ allowed: true, remaining: 0 });
    expect(await redis.client.zcard(bucket)).toBe(2);
  });

  it('prevents boundary bursts across adjacent windows', async () => {
    const bucket = key();
    const now = await redisNow();
    // A full quota consumed just before a fixed-window boundary.
    await redis.client.zadd(bucket, now - 100, 'a', now - 100, 'b', now - 100, 'c');
    expect((await consume(bucket, 3, 1_000)).allowed).toBe(false);
  });

  it('keeps every entry recorded in the same millisecond', async () => {
    const bucket = key();
    const decisions = await Promise.all(
      Array.from({ length: 20 }, () => consume(bucket, 50, 10_000)),
    );
    expect(decisions.every((decision) => decision.allowed)).toBe(true);
    expect(await redis.client.zcard(bucket)).toBe(20);
  });

  it('does not extend the block on rejection and expires keys', async () => {
    const bucket = key();
    await consume(bucket, 1, 400);
    const before = await redis.client.pttl(bucket);
    expect(before).toBeGreaterThan(0);
    expect(before).toBeLessThanOrEqual(400);
    expect((await consume(bucket, 1, 400)).allowed).toBe(false);
    expect(await redis.client.pttl(bucket)).toBeLessThanOrEqual(before);
    expect(await redis.client.zcard(bucket)).toBe(1);
    await expect.poll(() => redis.client.exists(bucket), { timeout: 3_000 }).toBe(0);
  });

  it('reloads the script after a cache flush', async () => {
    const bucket = key();
    await consume(bucket, 5, 5_000);
    await redis.client.script('FLUSH');
    expect((await consume(bucket, 5, 5_000)).allowed).toBe(true);
  });

  it('never exceeds capacity under concurrency', async () => {
    const bucket = key();
    const decisions = await Promise.all(
      Array.from({ length: 200 }, () => consume(bucket, 25, 10_000)),
    );
    expect(decisions.filter((decision) => decision.allowed)).toHaveLength(25);
  });
});

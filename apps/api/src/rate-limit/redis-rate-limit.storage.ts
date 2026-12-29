import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { describeRedisError, RedisService } from '../redis/redis.service';
import {
  RateLimitStorageError,
  type RateLimitBucketRequest,
  type RateLimitDecision,
  type RateLimitStorage,
} from './rate-limit.storage';
import { SLIDING_WINDOW_LOG_SCRIPT } from './sliding-window-log.lua';

type ScriptResult = [number, number, number, number];

type ScriptedClient = {
  devlabSlidingWindowLog(
    key: string,
    limit: number,
    windowMs: number,
    member: string,
  ): Promise<ScriptResult>;
};

@Injectable()
export class RedisRateLimitStorage implements RateLimitStorage {
  private readonly client: ScriptedClient;

  constructor(private readonly redis: RedisService) {
    redis.client.defineCommand('devlabSlidingWindowLog', {
      numberOfKeys: 1,
      lua: SLIDING_WINDOW_LOG_SCRIPT,
    });
    this.client = redis.client as unknown as ScriptedClient;
  }

  async consume(buckets: readonly RateLimitBucketRequest[]): Promise<RateLimitDecision[]> {
    const member = randomUUID();
    try {
      const results = await this.redis.run(() =>
        Promise.all(
          buckets.map((bucket) =>
            this.client.devlabSlidingWindowLog(bucket.key, bucket.limit, bucket.windowMs, member),
          ),
        ),
      );
      return buckets.map((bucket, index) => {
        const [allowed, remaining, retryAfterMs, resetAt] = results[index] as ScriptResult;
        return {
          allowed: allowed === 1,
          limit: bucket.limit,
          remaining,
          retryAfterMs,
          resetAt,
        };
      });
    } catch (error) {
      throw new RateLimitStorageError(describeRedisError(error));
    }
  }
}

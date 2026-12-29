import { Inject, Injectable } from '@nestjs/common';
import type { RateLimitPolicyId } from '../config/rate-limit-policies';
import { RateLimitKeyFactory } from './rate-limit-key.factory';
import { RateLimitPolicyRegistry, type RateLimitPolicy } from './rate-limit-policy.registry';
import { RateLimitException, RateLimitUnavailableException } from './rate-limit.exception';
import { RateLimitMetrics } from './rate-limit.metrics';
import {
  RATE_LIMIT_STORAGE,
  RateLimitStorageError,
  type RateLimitBucketRequest,
  type RateLimitDecision,
  type RateLimitStorage,
} from './rate-limit.storage';

export type RateLimitCheck = {
  policy: RateLimitPolicyId | RateLimitPolicy;
  identity: string;
};

@Injectable()
export class RateLimitService {
  constructor(
    private readonly registry: RateLimitPolicyRegistry,
    private readonly keys: RateLimitKeyFactory,
    @Inject(RATE_LIMIT_STORAGE) private readonly storage: RateLimitStorage,
    private readonly metrics: RateLimitMetrics,
  ) {}

  /**
   * Evaluates every check in one stage. Each bucket is charged independently;
   * a rejection reports the longest retry interval among the rejected buckets.
   */
  async enforce(checks: readonly RateLimitCheck[], requestId?: string): Promise<void> {
    if (checks.length === 0) {
      return;
    }
    const unique = new Map<string, { policy: RateLimitPolicy; bucket: RateLimitBucketRequest }>();
    for (const { policy, identity } of checks) {
      const resolved = typeof policy === 'string' ? this.registry.get(policy) : policy;
      const key = this.keys.create(resolved.id, identity);
      unique.set(key, {
        policy: resolved,
        bucket: { key, limit: resolved.limit, windowMs: resolved.windowMs },
      });
    }
    const entries = [...unique.values()];

    const started = performance.now();
    let decisions: RateLimitDecision[];
    try {
      decisions = await this.storage.consume(entries.map((entry) => entry.bucket));
    } catch (error) {
      const reason = error instanceof RateLimitStorageError ? error.reason : 'unexpected';
      const failOpen = entries.every((entry) => entry.policy.failOpen);
      this.metrics.recordStorageError(reason, failOpen, requestId);
      if (failOpen) {
        return;
      }
      throw new RateLimitUnavailableException();
    }
    this.metrics.recordStorageSuccess(performance.now() - started);

    let retryAfterMs = 0;
    entries.forEach((entry, index) => {
      const decision = decisions[index];
      if (!decision) {
        throw new RateLimitUnavailableException();
      }
      this.metrics.recordDecision(entry.policy.id, decision.allowed, requestId);
      if (!decision.allowed) {
        retryAfterMs = Math.max(retryAfterMs, decision.retryAfterMs);
      }
    });

    if (retryAfterMs > 0) {
      this.metrics.recordHttp429();
      throw new RateLimitException(retryAfterMs);
    }
  }
}

import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import type { RateLimitConfig } from '../config/env';
import type { RateLimitPolicyId } from '../config/rate-limit-policies';
import { InjectRateLimitConfig } from './rate-limit.config';

const LATENCY_BUCKETS_MS = [1, 2, 5, 10, 25, 50, 100, 250, 500, 1000] as const;

type PolicyCounters = { allowed: number; rejected: number };

export type RateLimitMetricsSnapshot = {
  allowed: number;
  rejected: number;
  http429: number;
  storageErrors: number;
  failOpen: number;
  available: boolean;
  policies: Partial<Record<RateLimitPolicyId, PolicyCounters>>;
  latency: { count: number; sumMs: number; maxMs: number; buckets: Record<string, number> };
};

function emptySnapshot(available: boolean): RateLimitMetricsSnapshot {
  return {
    allowed: 0,
    rejected: 0,
    http429: 0,
    storageErrors: 0,
    failOpen: 0,
    available,
    policies: {},
    latency: { count: 0, sumMs: 0, maxMs: 0, buckets: {} },
  };
}

/** Bounded, low-cardinality metrics flushed periodically as structured logs. */
@Injectable()
export class RateLimitMetrics implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger('RateLimit');
  private current = emptySnapshot(true);
  private readonly rejectionLogs = new Map<RateLimitPolicyId, { at: number; suppressed: number }>();
  private errorLog = { at: 0, suppressed: 0 };
  private timer: NodeJS.Timeout | undefined;

  constructor(@InjectRateLimitConfig() private readonly config: RateLimitConfig) {}

  onModuleInit(): void {
    if (this.config.environment === 'test') {
      return;
    }
    this.timer = setInterval(() => this.flush(), this.config.metricsIntervalMs);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    clearInterval(this.timer);
  }

  recordDecision(policyId: RateLimitPolicyId, allowed: boolean, requestId?: string): void {
    const counters = (this.current.policies[policyId] ??= { allowed: 0, rejected: 0 });
    if (allowed) {
      counters.allowed += 1;
      this.current.allowed += 1;
      return;
    }
    counters.rejected += 1;
    this.current.rejected += 1;
    this.logRejection(policyId, requestId);
  }

  recordHttp429(): void {
    this.current.http429 += 1;
  }

  recordStorageSuccess(durationMs: number): void {
    const latency = this.current.latency;
    latency.count += 1;
    latency.sumMs += durationMs;
    latency.maxMs = Math.max(latency.maxMs, durationMs);
    const bucket = LATENCY_BUCKETS_MS.find((bound) => durationMs <= bound);
    const label = bucket === undefined ? 'inf' : `le_${bucket}ms`;
    latency.buckets[label] = (latency.buckets[label] ?? 0) + 1;
    if (!this.current.available) {
      this.current.available = true;
      this.logger.log({ event: 'rate_limit.storage.recovered' });
    }
  }

  recordStorageError(reason: string, failOpen: boolean, requestId?: string): void {
    this.current.storageErrors += 1;
    this.current.available = false;
    if (failOpen) {
      this.current.failOpen += 1;
    }
    const now = Date.now();
    if (now - this.errorLog.at < this.config.rejectionLogIntervalMs) {
      this.errorLog.suppressed += 1;
      return;
    }
    this.logger.error({
      event: 'rate_limit.storage.error',
      reason,
      failOpen,
      suppressed: this.errorLog.suppressed,
      requestId,
    });
    this.errorLog = { at: now, suppressed: 0 };
  }

  snapshot(): RateLimitMetricsSnapshot {
    return structuredClone(this.current);
  }

  flush(): void {
    const snapshot = this.current;
    if (snapshot.latency.count > 0 || snapshot.storageErrors > 0) {
      this.logger.log({ event: 'rate_limit.metrics', ...snapshot });
    }
    this.current = emptySnapshot(snapshot.available);
  }

  private logRejection(policyId: RateLimitPolicyId, requestId?: string): void {
    const now = Date.now();
    const state = this.rejectionLogs.get(policyId);
    if (state && now - state.at < this.config.rejectionLogIntervalMs) {
      state.suppressed += 1;
      return;
    }
    this.logger.warn({
      event: 'rate_limit.rejected',
      policy: policyId,
      suppressed: state?.suppressed ?? 0,
      requestId,
    });
    this.rejectionLogs.set(policyId, { at: now, suppressed: 0 });
  }
}

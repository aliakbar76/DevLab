export const RATE_LIMIT_STORAGE = Symbol('RATE_LIMIT_STORAGE');

export type RateLimitBucketRequest = {
  key: string;
  limit: number;
  windowMs: number;
};

export type RateLimitDecision = {
  allowed: boolean;
  limit: number;
  remaining: number;
  retryAfterMs: number;
  /** Epoch milliseconds (store clock) when the next unit of capacity is released. */
  resetAt: number;
};

export class RateLimitStorageError extends Error {
  constructor(readonly reason: string) {
    super(`Rate limit storage unavailable: ${reason}`);
    this.name = 'RateLimitStorageError';
  }
}

export interface RateLimitStorage {
  /** Evaluates each bucket atomically and independently, in input order. */
  consume(buckets: readonly RateLimitBucketRequest[]): Promise<RateLimitDecision[]>;
}

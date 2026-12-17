import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { getEnvConfig } from '../config/env';

type Bucket = {
  count: number;
  resetAt: number;
};

@Injectable()
export class RateLimitService {
  private readonly buckets = new Map<string, Bucket>();

  assertLoginAllowed(key: string): void {
    const config = getEnvConfig();
    this.assertAllowed(
      `login:${key}`,
      config.AUTH_LOGIN_MAX_ATTEMPTS,
      config.AUTH_LOGIN_WINDOW_SECONDS,
    );
  }

  assertRegisterAllowed(key: string): void {
    const config = getEnvConfig();
    this.assertAllowed(
      `register:${key}`,
      config.AUTH_REGISTER_MAX_ATTEMPTS,
      config.AUTH_REGISTER_WINDOW_SECONDS,
    );
  }

  assertRefreshAllowed(key: string): void {
    const config = getEnvConfig();
    this.assertAllowed(
      `refresh:${key}`,
      config.AUTH_REFRESH_MAX_ATTEMPTS,
      config.AUTH_REFRESH_WINDOW_SECONDS,
    );
  }

  /** Test helper — clears all buckets between cases. */
  reset(): void {
    this.buckets.clear();
  }

  private assertAllowed(key: string, maxAttempts: number, windowSeconds: number): void {
    const now = Date.now();
    const existing = this.buckets.get(key);

    if (!existing || existing.resetAt <= now) {
      this.buckets.set(key, { count: 1, resetAt: now + windowSeconds * 1000 });
      return;
    }

    if (existing.count >= maxAttempts) {
      throw new HttpException(
        {
          statusCode: HttpStatus.TOO_MANY_REQUESTS,
          code: 'RATE_LIMITED',
          message: 'Too many attempts. Try again later.',
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    existing.count += 1;
    this.buckets.set(key, existing);
  }
}

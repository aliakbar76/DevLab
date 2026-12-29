import { HttpException, HttpStatus } from '@nestjs/common';
import {
  AUTH_ERROR_CODES,
  type RateLimitError,
  type RateLimitUnavailableError,
} from '@devlab/contracts';

export function toRetryAfterSeconds(retryAfterMs: number): number {
  return Math.max(1, Math.ceil(retryAfterMs / 1000));
}

export class RateLimitException extends HttpException {
  readonly retryAfterSeconds: number;
  readonly body: RateLimitError;

  constructor(retryAfterMs: number) {
    const retryAfterSeconds = toRetryAfterSeconds(retryAfterMs);
    const body: RateLimitError = {
      statusCode: 429,
      code: AUTH_ERROR_CODES.RATE_LIMIT_EXCEEDED,
      message: 'Too many requests. Please try again later.',
      retryAfter: retryAfterSeconds,
    };
    super(body, HttpStatus.TOO_MANY_REQUESTS);
    this.retryAfterSeconds = retryAfterSeconds;
    this.body = body;
  }

  headers(): Record<string, string> {
    return {
      'Retry-After': String(this.retryAfterSeconds),
      'Cache-Control': 'no-store',
    };
  }
}

export class RateLimitUnavailableException extends HttpException {
  readonly body: RateLimitUnavailableError;

  constructor() {
    const body: RateLimitUnavailableError = {
      statusCode: 503,
      code: AUTH_ERROR_CODES.RATE_LIMIT_UNAVAILABLE,
      message: 'Service temporarily unavailable. Please try again later.',
    };
    super(body, HttpStatus.SERVICE_UNAVAILABLE);
    this.body = body;
  }

  headers(): Record<string, string> {
    return { 'Cache-Control': 'no-store' };
  }
}

export type RateLimitHttpException = RateLimitException | RateLimitUnavailableException;

export function isRateLimitHttpException(error: unknown): error is RateLimitHttpException {
  return error instanceof RateLimitException || error instanceof RateLimitUnavailableException;
}

import { AUTH_ERROR_CODES } from '@devlab/contracts';

export const DEFAULT_RETRY_AFTER_SECONDS = 30;
const MAX_RETRY_AFTER_SECONDS = 86_400;

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly body?: unknown,
    /** Seconds to wait, set for HTTP 429 responses. */
    readonly retryAfterSeconds?: number,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export function readErrorMessage(body: unknown, status: number): string {
  if (typeof body === 'object' && body !== null && 'message' in body) {
    const message = (body as { message: unknown }).message;
    if (typeof message === 'string') {
      return message;
    }
    if (Array.isArray(message)) {
      return message.map(String).join(', ');
    }
  }
  return `Request failed (${status})`;
}

function clampSeconds(value: number): number {
  return Math.min(MAX_RETRY_AFTER_SECONDS, Math.max(1, Math.ceil(value)));
}

/** Parses a Retry-After header (delta seconds or HTTP date), falling back to the body. */
export function parseRetryAfter(
  header: string | null,
  body?: unknown,
  now: number = Date.now(),
): number {
  const value = header?.trim();
  if (value) {
    if (/^\d+$/.test(value)) {
      return clampSeconds(Number(value));
    }
    const date = Date.parse(value);
    if (!Number.isNaN(date)) {
      return clampSeconds((date - now) / 1000);
    }
  }
  if (typeof body === 'object' && body !== null && 'retryAfter' in body) {
    const retryAfter = (body as { retryAfter: unknown }).retryAfter;
    if (typeof retryAfter === 'number' && Number.isFinite(retryAfter) && retryAfter > 0) {
      return clampSeconds(retryAfter);
    }
  }
  return DEFAULT_RETRY_AFTER_SECONDS;
}

let localizedMessages: { limited: string; unavailable: string } | null = null;

export function setRateLimitMessages(messages: { limited: string; unavailable: string } | null) {
  localizedMessages = messages;
}

function localizedMessage(status: number, body: unknown): string {
  if (localizedMessages) {
    if (status === 429) return localizedMessages.limited;
    if (status === 503 && readCode(body) === AUTH_ERROR_CODES.RATE_LIMIT_UNAVAILABLE) {
      return localizedMessages.unavailable;
    }
  }
  return readErrorMessage(body, status);
}

function readCode(body: unknown): unknown {
  return typeof body === 'object' && body !== null && 'code' in body
    ? (body as { code: unknown }).code
    : undefined;
}

export function toApiError(response: Response, body: unknown): ApiError {
  return new ApiError(
    localizedMessage(response.status, body),
    response.status,
    body,
    response.status === 429
      ? parseRetryAfter(response.headers.get('Retry-After'), body)
      : undefined,
  );
}

export function isRateLimitError(error: unknown): error is ApiError {
  return error instanceof ApiError && error.status === 429;
}

/** Failures that are temporary and say nothing about session validity. */
export function isTransientApiError(error: unknown): error is ApiError {
  if (!(error instanceof ApiError)) return false;
  if (error.status === 429) return true;
  return error.status === 503 && readCode(error.body) === AUTH_ERROR_CODES.RATE_LIMIT_UNAVAILABLE;
}

export function retryAfterOf(error: ApiError): number {
  return error.retryAfterSeconds ?? DEFAULT_RETRY_AFTER_SECONDS;
}

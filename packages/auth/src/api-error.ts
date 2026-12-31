import {
  AUTH_ERROR_CODES,
  type ApiFieldError,
} from '@devlab/contracts';

export const DEFAULT_RETRY_AFTER_SECONDS = 30;
export const DEFAULT_API_TIMEOUT_MS = 15_000;
export const LONG_API_TIMEOUT_MS = 60_000;
const MAX_RETRY_AFTER_SECONDS = 86_400;

export type FieldErrorMap = Record<string, string[]>;

export class ApiError extends Error {
  readonly code?: string;
  readonly requestId?: string;
  readonly fieldErrors: ApiFieldError[];

  constructor(
    message: string,
    readonly status: number,
    readonly body?: unknown,
    /** Seconds to wait, set for HTTP 429 responses. */
    readonly retryAfterSeconds?: number,
  ) {
    super(message);
    this.name = 'ApiError';
    this.code = readErrorCode(body);
    this.requestId = readRequestId(body);
    this.fieldErrors = readFieldErrors(body);
  }
}

export class NetworkError extends Error {
  override readonly cause?: unknown;

  constructor(message = 'Network request failed', cause?: unknown) {
    super(message);
    this.name = 'NetworkError';
    this.cause = cause;
  }
}

export class TimeoutError extends Error {
  constructor(readonly timeoutMs: number) {
    super('Request timed out');
    this.name = 'TimeoutError';
  }
}

export class RequestAbortedError extends Error {
  constructor() {
    super('Request cancelled');
    this.name = 'AbortError';
  }
}

export class UnexpectedResponseError extends Error {
  constructor(
    message: string,
    readonly status?: number,
    readonly requestId?: string,
  ) {
    super(message);
    this.name = 'UnexpectedResponseError';
  }
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}

export function isNetworkError(error: unknown): error is NetworkError {
  return error instanceof NetworkError;
}

export function isTimeoutError(error: unknown): error is TimeoutError {
  return error instanceof TimeoutError;
}

export function isAbortError(error: unknown): boolean {
  return (
    error instanceof RequestAbortedError ||
    (error instanceof Error && error.name === 'AbortError')
  );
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

export function readErrorCode(body: unknown): string | undefined {
  const code = readCode(body);
  return typeof code === 'string' && code.length > 0 ? code : undefined;
}

export function readRequestId(body: unknown, header?: string | null): string | undefined {
  if (header && header.trim().length > 0) return header.trim();
  if (typeof body === 'object' && body !== null && 'requestId' in body) {
    const requestId = (body as { requestId: unknown }).requestId;
    if (typeof requestId === 'string' && requestId.length > 0) return requestId;
  }
  return undefined;
}

export function readFieldErrors(body: unknown): ApiFieldError[] {
  if (typeof body !== 'object' || body === null || !('fieldErrors' in body)) {
    return [];
  }
  const fieldErrors = (body as { fieldErrors: unknown }).fieldErrors;
  if (Array.isArray(fieldErrors)) {
    return fieldErrors.flatMap((item) => {
      if (!item || typeof item !== 'object') return [];
      const field = item as Record<string, unknown>;
      if (typeof field.path !== 'string') return [];
      return [
        {
          path: field.path,
          code: typeof field.code === 'string' ? field.code : 'VALIDATION_ERROR',
          message: typeof field.message === 'string' ? field.message : 'Invalid value',
        },
      ];
    });
  }
  if (fieldErrors && typeof fieldErrors === 'object') {
    return Object.entries(fieldErrors as FieldErrorMap).flatMap(([path, messages]) =>
      (Array.isArray(messages) ? messages : [String(messages)]).map((message) => ({
        path,
        code: 'VALIDATION_ERROR',
        message,
      })),
    );
  }
  return [];
}

export function toApiError(response: Response, body: unknown): ApiError {
  const error = new ApiError(
    localizedMessage(response.status, body),
    response.status,
    body,
    response.status === 429 ||
    (response.status === 503 && readCode(body) === AUTH_ERROR_CODES.RATE_LIMIT_UNAVAILABLE)
      ? parseRetryAfter(response.headers.get('Retry-After'), body)
      : undefined,
  );
  const requestId = readRequestId(body, response.headers.get('X-Request-Id'));
  if (requestId && !error.requestId) {
    Object.defineProperty(error, 'requestId', { value: requestId });
  }
  return error;
}

export function isRateLimitError(error: unknown): error is ApiError {
  return error instanceof ApiError && error.status === 429;
}

/** Rate-limit failures that should enter cooldown, not logout. */
export function isTransientApiError(error: unknown): boolean {
  if (!(error instanceof ApiError)) return false;
  if (error.status === 429) return true;
  return error.status === 503 && readCode(error.body) === AUTH_ERROR_CODES.RATE_LIMIT_UNAVAILABLE;
}

/**
 * Failures that say nothing about session validity.
 * Used by bootstrap/refresh so a blip does not log the user out.
 */
export function isTemporaryAuthFailure(error: unknown): boolean {
  if (isAbortError(error)) return false;
  if (isNetworkError(error) || isTimeoutError(error)) return true;
  if (isTransientApiError(error)) return true;
  return error instanceof ApiError && error.status >= 500;
}

export function retryAfterOf(error: unknown): number {
  if (error instanceof ApiError) {
    return error.retryAfterSeconds ?? DEFAULT_RETRY_AFTER_SECONDS;
  }
  return DEFAULT_RETRY_AFTER_SECONDS;
}

export function isRetryableQueryError(error: unknown): boolean {
  if (isAbortError(error) || isTransientApiError(error)) return false;
  if (isNetworkError(error) || isTimeoutError(error)) return true;
  if (!(error instanceof ApiError)) return false;
  if (error.status === 503 && error.code === AUTH_ERROR_CODES.RATE_LIMIT_UNAVAILABLE) {
    return false;
  }
  return error.status === 500 || error.status === 502 || error.status === 503 || error.status === 504;
}

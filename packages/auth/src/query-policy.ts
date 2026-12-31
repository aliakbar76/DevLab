import { isRetryableQueryError } from './api-error';

/** Two automatic retries after the first attempt: three tries total. */
export const MAX_QUERY_RETRIES = 2;
const BASE_RETRY_DELAY_MS = 300;
const MAX_RETRY_DELAY_MS = 4_000;

/** TanStack Query retry policy for safe, read-only requests. */
export function shouldRetryQuery(failureCount: number, error: unknown): boolean {
  if (!isRetryableQueryError(error)) return false;
  return failureCount < MAX_QUERY_RETRIES;
}

export function queryRetryDelay(attemptIndex: number): number {
  const exponential = Math.min(MAX_RETRY_DELAY_MS, BASE_RETRY_DELAY_MS * 2 ** attemptIndex);
  const jitter = Math.floor(Math.random() * 150);
  return exponential + jitter;
}

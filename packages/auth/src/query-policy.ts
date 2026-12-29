import { isTransientApiError } from './api-error';

const MAX_QUERY_RETRIES = 3;

/** TanStack Query retry policy that never immediately retries rate limited requests. */
export function shouldRetryQuery(failureCount: number, error: unknown): boolean {
  if (isTransientApiError(error)) return false;
  return failureCount < MAX_QUERY_RETRIES;
}

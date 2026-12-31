import { describe, expect, it } from 'vitest';
import {
  ApiError,
  NetworkError,
  RequestAbortedError,
  TimeoutError,
  UnexpectedResponseError,
  isAbortError,
  isRetryableQueryError,
  isTemporaryAuthFailure,
  isTransientApiError,
  readFieldErrors,
  toApiError,
} from './api-error';
import { composeAbortSignals, readResponseBody } from './http-body';
import { queryRetryDelay, shouldRetryQuery } from './query-policy';
import { createErrorDedupe } from './error-dedupe';
import {
  classifyModalError,
  errorCodeOf,
  isDecisionNeededFailure,
  requestIdOf,
  resolveClientFieldError,
  resolveErrorMessage,
  resolveFieldErrorMessage,
  resolveModalCopy,
  translateFormFieldError,
} from './error-messages';

describe('api error parsing', () => {
  it('reads requestId from body or header', () => {
    const response = new Response(null, {
      status: 404,
      headers: { 'X-Request-Id': 'header-id-01' },
    });
    const error = toApiError(response, {
      statusCode: 404,
      code: 'PROJECT_NOT_FOUND',
      message: 'Project not found',
      requestId: 'body-id-01',
    });
    expect(error).toBeInstanceOf(ApiError);
    expect(error.code).toBe('PROJECT_NOT_FOUND');
    expect(error.requestId).toBe('body-id-01');
  });

  it('normalizes array and record fieldErrors', () => {
    expect(
      readFieldErrors({
        fieldErrors: [{ path: 'name', code: 'TOO_LONG', message: 'Too long' }],
      }),
    ).toEqual([{ path: 'name', code: 'TOO_LONG', message: 'Too long' }]);
    expect(readFieldErrors({ fieldErrors: { name: ['Required'] } })).toEqual([
      { path: 'name', code: 'VALIDATION_ERROR', message: 'Required' },
    ]);
  });

  it('parses JSON, empty, HTML, and plain text bodies', async () => {
    await expect(
      readResponseBody(
        new Response('{"ok":true}', { headers: { 'content-type': 'application/json' } }),
      ),
    ).resolves.toEqual({ ok: true });
    await expect(readResponseBody(new Response(''))).resolves.toBeUndefined();
    await expect(
      readResponseBody(new Response('<html>nope</html>', { headers: { 'content-type': 'text/html' } })),
    ).resolves.toBe('<html>nope</html>');
    await expect(
      readResponseBody(new Response('plain', { headers: { 'content-type': 'text/plain' } })),
    ).resolves.toBe('plain');
    await expect(
      readResponseBody(new Response('{bad', { headers: { 'content-type': 'application/json' } })),
    ).resolves.toBe('{bad');
  });
});

describe('timeout vs cancel', () => {
  it('marks timeout separately from caller abort', async () => {
    const timeout = composeAbortSignals(undefined, 5);
    await new Promise((resolve) => setTimeout(resolve, 15));
    expect(timeout.didTimeout()).toBe(true);
    expect(timeout.signal.aborted).toBe(true);
    timeout.cleanup();

    const caller = new AbortController();
    const composed = composeAbortSignals(caller.signal, 1_000);
    caller.abort();
    expect(composed.didTimeout()).toBe(false);
    expect(composed.signal.aborted).toBe(true);
    composed.cleanup();
  });
});

describe('query retry policy', () => {
  it('retries network, timeout, and 5xx at most twice', () => {
    expect(shouldRetryQuery(0, new NetworkError())).toBe(true);
    expect(shouldRetryQuery(1, new TimeoutError(15_000))).toBe(true);
    expect(shouldRetryQuery(2, new ApiError('x', 500))).toBe(false);
    expect(shouldRetryQuery(0, new ApiError('x', 502))).toBe(true);
  });

  it('does not retry 4xx, abort, auth, or rate-limit unavailability', () => {
    expect(shouldRetryQuery(0, new ApiError('x', 404))).toBe(false);
    expect(shouldRetryQuery(0, new ApiError('x', 401))).toBe(false);
    expect(shouldRetryQuery(0, new RequestAbortedError())).toBe(false);
    expect(
      shouldRetryQuery(
        0,
        new ApiError('x', 503, { code: 'RATE_LIMIT_UNAVAILABLE' }),
      ),
    ).toBe(false);
    expect(isRetryableQueryError(new ApiError('x', 429))).toBe(false);
  });

  it('uses bounded exponential backoff with jitter', () => {
    const delay = queryRetryDelay(3);
    expect(delay).toBeGreaterThanOrEqual(2400);
    expect(delay).toBeLessThanOrEqual(4150);
  });
});

describe('temporary auth failures', () => {
  it('treats network, timeout, and 5xx as temporary', () => {
    expect(isTemporaryAuthFailure(new NetworkError())).toBe(true);
    expect(isTemporaryAuthFailure(new TimeoutError(1))).toBe(true);
    expect(isTemporaryAuthFailure(new ApiError('x', 500))).toBe(true);
    expect(isTemporaryAuthFailure(new ApiError('x', 401))).toBe(false);
    expect(isTransientApiError(new ApiError('x', 500))).toBe(false);
    expect(isAbortError(new RequestAbortedError())).toBe(true);
  });
});

describe('error message mapping', () => {
  const t = (path: string) => path;

  it('maps codes and transport failures without using raw Error.message', () => {
    expect(resolveErrorMessage(new NetworkError(), t as never)).toBe('errors.network');
    expect(resolveErrorMessage(new TimeoutError(1), t as never)).toBe('errors.timeout');
    expect(
      resolveErrorMessage(new ApiError('secret', 404, { code: 'PROJECT_NOT_FOUND' }), t as never),
    ).toBe('errors.projectNotFound');
    expect(resolveErrorMessage(new ApiError('secret', 403), t as never)).toBe('errors.forbidden');
    expect(resolveFieldErrorMessage({ path: 'name', code: 'TOO_LONG', message: 'Too long' }, t as never)).toBe(
      'fieldErrors.TOO_LONG',
    );
  });

  it('maps client Zod field errors without showing raw schema text', () => {
    expect(
      resolveClientFieldError(
        { type: 'too_small', message: 'String must contain at least 1 character(s)' },
        t as never,
      ),
    ).toBe('fieldErrors.REQUIRED');
    expect(
      resolveClientFieldError(
        { type: 'too_small', message: 'String must contain at least 8 character(s)' },
        t as never,
      ),
    ).toBe('fieldErrors.TOO_SHORT');
    expect(resolveClientFieldError({ type: 'custom', message: 'Passwords do not match' }, t as never)).toBe(
      'fieldErrors.PASSWORD_MISMATCH',
    );
    expect(resolveClientFieldError({ type: 'invalid_string', message: 'Invalid email' }, t as never)).toBe(
      'validation.invalidEmail',
    );
    expect(
      resolveClientFieldError({ type: 'custom', message: 'Enter a structurally valid 10-digit national ID' }, t as never),
    ).toBe('profile.validation.nationalIdInvalid');
  });

  it('re-resolves stored field errors with the current translator', () => {
    expect(
      translateFormFieldError(
        { type: 'custom', message: 'Enter a structurally valid 10-digit national ID' },
        t as never,
      ),
    ).toBe('profile.validation.nationalIdInvalid');
    expect(translateFormFieldError({ type: 'server', message: 'TOO_LONG' }, t as never)).toBe('fieldErrors.TOO_LONG');
  });
});

describe('smart error modal classification', () => {
  const t = (path: string) => path;

  it('maps network, timeout, and 5xx to the three modal kinds', () => {
    expect(classifyModalError(new NetworkError())).toBe('network');
    expect(classifyModalError(new TimeoutError(1))).toBe('timeout');
    expect(classifyModalError(new ApiError('x', 500, { code: 'INTERNAL_ERROR' }))).toBe('server');
    expect(classifyModalError(new UnexpectedResponseError('bad', 502, 'req-1'))).toBe('server');
    expect(isDecisionNeededFailure(new ApiError('x', 404))).toBe(false);
    expect(isDecisionNeededFailure(new ApiError('x', 401))).toBe(false);
    expect(classifyModalError(new ApiError('x', 503, { code: 'RATE_LIMIT_UNAVAILABLE' }))).toBe(
      'unavailable',
    );
    expect(isDecisionNeededFailure(new ApiError('x', 503, { code: 'RATE_LIMIT_UNAVAILABLE' }))).toBe(
      true,
    );
    expect(isDecisionNeededFailure(new ApiError('x', 429, { code: 'RATE_LIMIT_EXCEEDED' }))).toBe(
      false,
    );
  });

  it('uses explicit offline copy only when the browser is confirmed offline', () => {
    expect(resolveModalCopy(new NetworkError(), t as never, false)).toEqual({
      kind: 'network',
      title: 'errors.modalNetworkTitle',
      description: 'errors.modalNetworkDescription',
    });
    expect(resolveModalCopy(new NetworkError(), t as never, true)).toEqual({
      kind: 'network',
      title: 'errors.modalOfflineTitle',
      description: 'errors.modalOfflineDescription',
    });
    expect(resolveModalCopy(new TimeoutError(1), t as never, true).title).toBe(
      'errors.modalTimeoutTitle',
    );
  });

  it('reads request IDs and technical codes without exposing them as titles', () => {
    const apiError = new ApiError('secret', 503, {
      code: 'INTERNAL_ERROR',
      requestId: 'rid-9',
    });
    expect(requestIdOf(apiError)).toBe('rid-9');
    expect(errorCodeOf(apiError)).toBe('INTERNAL_ERROR');
    expect(errorCodeOf(new NetworkError())).toBe('NETWORK_ERROR');
    expect(resolveModalCopy(apiError, t as never, false).title).toBe('errors.modalServerTitle');
    expect(
      resolveModalCopy(new ApiError('secret', 503, { code: 'RATE_LIMIT_UNAVAILABLE' }), t as never, false),
    ).toEqual({
      kind: 'unavailable',
      title: 'rateLimit.unavailable',
      description: 'rateLimit.ready',
    });
  });
});

describe('error presentation dedupe', () => {
  it('skips repeats inside the window and caps stored keys', () => {
    const dedupe = createErrorDedupe(1_000, 2);
    expect(dedupe.shouldSkip('a', 1_000)).toBe(false);
    expect(dedupe.shouldSkip('a', 1_200)).toBe(true);
    expect(dedupe.shouldSkip('b', 1_200)).toBe(false);
    expect(dedupe.shouldSkip('c', 1_200)).toBe(false);
    expect(dedupe.size()).toBeLessThanOrEqual(2);
    dedupe.clear();
    expect(dedupe.size()).toBe(0);
  });
});

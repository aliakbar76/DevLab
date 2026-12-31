import type { FastifyInstance } from 'fastify';
import { normalizeException } from './error-normalizer';
import { replyAlreadySent, sendNormalizedError } from './error-response';

/**
 * Covers parser, payload, and multipart failures that never enter Nest filters.
 * Nest-handled exceptions still flow through GlobalExceptionFilter.
 */
export function registerFastifyErrorHandler(fastify: FastifyInstance): void {
  const previous = fastify.errorHandler;
  fastify.setErrorHandler((error, request, reply) => {
    if (replyAlreadySent(reply)) {
      return;
    }
    const normalized = normalizeException(error, request);
    const isFastifyLevel =
      error instanceof SyntaxError ||
      (typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        typeof (error as { code?: unknown }).code === 'string' &&
        String((error as { code: string }).code).startsWith('FST_'));

    if (isFastifyLevel || normalized.statusCode === 413 || normalized.statusCode === 415) {
      sendNormalizedError(request, reply, normalized, error);
      return;
    }

    previous.call(fastify, error, request, reply);
  });
}

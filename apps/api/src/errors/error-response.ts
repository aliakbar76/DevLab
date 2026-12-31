import type { FastifyReply, FastifyRequest } from 'fastify';
import { REQUEST_ID_HEADER } from '@devlab/contracts';
import { routeTemplate, sanitizeLogDetails } from './log-redaction';
import type { NormalizedError } from './error-normalizer';

const ERROR_HANDLED = Symbol('devlabErrorHandled');

type RequestWithErrorFlag = FastifyRequest & { [ERROR_HANDLED]?: boolean };

export function replyAlreadySent(reply: FastifyReply): boolean {
  return Boolean(reply.sent || reply.raw.headersSent || reply.raw.writableEnded);
}

export function markErrorHandled(request: FastifyRequest): boolean {
  const flagged = request as RequestWithErrorFlag;
  if (flagged[ERROR_HANDLED]) return false;
  flagged[ERROR_HANDLED] = true;
  return true;
}

export function sendNormalizedError(
  request: FastifyRequest,
  reply: FastifyReply,
  normalized: NormalizedError,
  exception: unknown,
): void {
  if (replyAlreadySent(reply)) {
    return;
  }
  if (!markErrorHandled(request)) {
    return;
  }

  logNormalizedError(request, normalized, exception);

  const headers = {
    ...normalized.headers,
    [REQUEST_ID_HEADER]: String(request.id),
  };
  void reply.code(normalized.statusCode).headers(headers).send(normalized.body);
}

function logNormalizedError(
  request: FastifyRequest,
  normalized: NormalizedError,
  exception: unknown,
): void {
  const payload = sanitizeLogDetails({
    requestId: String(request.id),
    method: request.method,
    route: routeTemplate(request),
    statusCode: normalized.statusCode,
    code: typeof normalized.body.code === 'string' ? normalized.body.code : 'UNKNOWN',
  });

  if (normalized.unexpected) {
    request.log.error({
      ...payload,
      err: exception instanceof Error ? exception : undefined,
    });
    return;
  }
  request.log.warn(payload);
}

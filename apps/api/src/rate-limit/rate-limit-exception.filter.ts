import { Catch, type ArgumentsHost, type ExceptionFilter } from '@nestjs/common';
import { REQUEST_ID_HEADER } from '@devlab/contracts';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { markErrorHandled, replyAlreadySent } from '../errors/error-response';
import {
  RateLimitException,
  RateLimitUnavailableException,
  type RateLimitHttpException,
} from './rate-limit.exception';

export function sendRateLimitError(
  reply: FastifyReply,
  error: RateLimitHttpException,
  request?: FastifyRequest,
): FastifyReply {
  if (replyAlreadySent(reply)) {
    return reply;
  }
  if (request && !markErrorHandled(request)) {
    return reply;
  }
  const requestId = request ? String(request.id) : undefined;
  const body = requestId ? { ...error.body, requestId } : error.body;
  const headers = {
    ...error.headers(),
    ...(requestId ? { [REQUEST_ID_HEADER]: requestId } : {}),
  };
  return reply.code(error.getStatus()).headers(headers).send(body);
}

@Catch(RateLimitException, RateLimitUnavailableException)
export class RateLimitExceptionFilter implements ExceptionFilter<RateLimitHttpException> {
  catch(exception: RateLimitHttpException, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    sendRateLimitError(
      http.getResponse<FastifyReply>(),
      exception,
      http.getRequest<FastifyRequest>(),
    );
  }
}

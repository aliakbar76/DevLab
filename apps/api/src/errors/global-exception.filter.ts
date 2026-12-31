import { Catch, type ArgumentsHost, type ExceptionFilter } from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { isRateLimitHttpException } from '../rate-limit/rate-limit.exception';
import { sendRateLimitError } from '../rate-limit/rate-limit-exception.filter';
import { normalizeException } from './error-normalizer';
import { sendNormalizedError } from './error-response';

@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const request = http.getRequest<FastifyRequest>();
    const reply = http.getResponse<FastifyReply>();
    if (isRateLimitHttpException(exception)) {
      sendRateLimitError(reply, exception, request);
      return;
    }
    sendNormalizedError(request, reply, normalizeException(exception, request), exception);
  }
}

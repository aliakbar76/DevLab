import { Catch, type ArgumentsHost, type ExceptionFilter } from '@nestjs/common';
import type { FastifyReply } from 'fastify';
import {
  RateLimitException,
  RateLimitUnavailableException,
  type RateLimitHttpException,
} from './rate-limit.exception';

export function sendRateLimitError(
  reply: FastifyReply,
  error: RateLimitHttpException,
): FastifyReply {
  return reply.code(error.getStatus()).headers(error.headers()).send(error.body);
}

@Catch(RateLimitException, RateLimitUnavailableException)
export class RateLimitExceptionFilter implements ExceptionFilter<RateLimitHttpException> {
  catch(exception: RateLimitHttpException, host: ArgumentsHost): void {
    sendRateLimitError(host.switchToHttp().getResponse<FastifyReply>(), exception);
  }
}

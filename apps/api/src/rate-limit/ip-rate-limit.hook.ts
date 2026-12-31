import { Injectable } from '@nestjs/common';
import type { FastifyInstance, HTTPMethods } from 'fastify';
import { sendRateLimitError } from './rate-limit-exception.filter';
import { RateLimitIdentityResolver } from './rate-limit-identity.resolver';
import { RateLimitPolicyRegistry } from './rate-limit-policy.registry';
import { RateLimitRouteResolver } from './rate-limit-route.resolver';
import { isRateLimitHttpException } from './rate-limit.exception';
import { RateLimitService } from './rate-limit.service';

/**
 * Runs before body parsing, routing failures, and authentication.
 * CORS preflights are answered by the earlier CORS hook; any OPTIONS request
 * that reaches this hook is limited like every other request.
 */
@Injectable()
export class IpRateLimitHook {
  constructor(
    private readonly routes: RateLimitRouteResolver,
    private readonly registry: RateLimitPolicyRegistry,
    private readonly identities: RateLimitIdentityResolver,
    private readonly limiter: RateLimitService,
  ) {}

  register(fastify: FastifyInstance): void {
    fastify.addHook('onReady', async () => {
      this.routes.assertRegistered(
        (method, path) =>
          fastify.hasRoute({ method: method as HTTPMethods, url: path }) ||
          fastify.hasRoute({ method: method as HTTPMethods, url: `${path}/` }),
      );
    });

    fastify.addHook('onRequest', async (request, reply) => {
      const template = request.is404 ? undefined : request.routeOptions.url;
      const route = this.routes.forTemplate(request.method, template);
      const policies = this.registry.resolve('edge', route);
      if (policies.length === 0) {
        return;
      }
      const identity = this.identities.clientIp(request);
      try {
        await this.limiter.enforce(
          policies.map((policy) => ({ policy, identity })),
          request.id,
        );
      } catch (error) {
        if (isRateLimitHttpException(error)) {
          return sendRateLimitError(reply, error, request);
        }
        throw error;
      }
    });
  }
}

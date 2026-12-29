import { Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
import type { CurrentUser } from '../identity/identity.types';
import { RateLimitIdentityResolver } from './rate-limit-identity.resolver';
import { RateLimitPolicyRegistry } from './rate-limit-policy.registry';
import { RateLimitRouteResolver } from './rate-limit-route.resolver';
import { RateLimitService } from './rate-limit.service';

/** Enforces user-based policies using the identity established by JwtAuthGuard. */
@Injectable()
export class RateLimitGuard implements CanActivate {
  constructor(
    private readonly routes: RateLimitRouteResolver,
    private readonly registry: RateLimitPolicyRegistry,
    private readonly identities: RateLimitIdentityResolver,
    private readonly limiter: RateLimitService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<FastifyRequest & { user?: CurrentUser }>();
    const route = this.routes.read(
      context.getClass(),
      context.getHandler() as (...args: never[]) => unknown,
      request.method,
    );
    const policies = this.registry.resolve('authenticated', route);
    if (policies.length === 0) {
      return true;
    }
    if (!request.user) {
      if (policies.some((policy) => policy.scope === 'endpoint')) {
        throw new Error('User rate limit policy declared on an unauthenticated route');
      }
      return true;
    }

    const identity = this.identities.user(request.user);
    await this.limiter.enforce(
      policies.map((policy) => ({ policy, identity })),
      request.id,
    );
    return true;
  }
}

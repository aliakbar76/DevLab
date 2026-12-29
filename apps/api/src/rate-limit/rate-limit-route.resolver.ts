import { Injectable, RequestMethod, type OnModuleInit, type Type } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { DiscoveryService, MetadataScanner, Reflector } from '@nestjs/core';
import { IS_ADMIN_KEY } from '../auth/admin.decorator';
import type { RateLimitPolicyId } from '../config/rate-limit-policies';
import { RateLimitPolicyRegistry, type RouteRateLimitMetadata } from './rate-limit-policy.registry';
import { RATE_LIMIT_POLICIES_KEY, SKIP_RATE_LIMIT_KEY } from './rate-limit.decorators';

export const RATE_LIMIT_EXEMPT_ROUTES: ReadonlySet<string> = new Set([
  '/health',
  '/health/live',
  '/health/ready',
]);

type Handler = (...args: never[]) => unknown;

export function joinRoutePath(controllerPath: string, handlerPath: string): string {
  const segments = [controllerPath, handlerPath]
    .flatMap((part) => part.split('/'))
    .filter((segment) => segment.length > 0);
  return `/${segments.join('/')}`;
}

function toList(value: string | string[] | undefined): string[] {
  if (value === undefined) return ['/'];
  return Array.isArray(value) ? value : [value];
}

@Injectable()
export class RateLimitRouteResolver implements OnModuleInit {
  private readonly routes = new Map<string, RouteRateLimitMetadata>();

  constructor(
    private readonly discovery: DiscoveryService,
    private readonly scanner: MetadataScanner,
    private readonly reflector: Reflector,
    private readonly registry: RateLimitPolicyRegistry,
  ) {}

  onModuleInit(): void {
    for (const wrapper of this.discovery.getControllers()) {
      const controller = wrapper.metatype as Type | undefined;
      const instance = wrapper.instance as object | undefined;
      if (!controller || !instance) continue;
      const prototype = Object.getPrototypeOf(instance) as Record<string, Handler>;
      const controllerPaths = toList(this.reflector.get(PATH_METADATA, controller));

      for (const name of this.scanner.getAllMethodNames(prototype)) {
        const handler = prototype[name];
        if (!handler) continue;
        const methodCode = this.reflector.get<RequestMethod | undefined>(METHOD_METADATA, handler);
        if (methodCode === undefined) continue;
        const method = RequestMethod[methodCode];
        const handlerPaths = toList(this.reflector.get(PATH_METADATA, handler));

        for (const controllerPath of controllerPaths) {
          for (const handlerPath of handlerPaths) {
            const path = joinRoutePath(controllerPath, handlerPath);
            const metadata = this.read(controller, handler, method);
            this.validate(path, metadata);
            this.routes.set(`${method} ${path}`, metadata);
          }
        }
      }
    }
  }

  read(controller: Type, handler: Handler, method: string): RouteRateLimitMetadata {
    const classPolicies =
      this.reflector.get<RateLimitPolicyId[] | undefined>(RATE_LIMIT_POLICIES_KEY, controller) ??
      [];
    const handlerPolicies =
      this.reflector.get<RateLimitPolicyId[] | undefined>(RATE_LIMIT_POLICIES_KEY, handler) ?? [];
    return {
      policies: [...new Set([...classPolicies, ...handlerPolicies])],
      skip:
        this.reflector.getAllAndOverride<boolean>(SKIP_RATE_LIMIT_KEY, [handler, controller]) ??
        false,
      adminOnly:
        this.reflector.getAllAndOverride<boolean>(IS_ADMIN_KEY, [handler, controller]) ?? false,
      method,
    };
  }

  /** Looks up metadata by the Fastify route template, never the raw URL. */
  forTemplate(method: string, template: string | undefined): RouteRateLimitMetadata {
    const fallback: RouteRateLimitMetadata = {
      policies: [],
      skip: false,
      adminOnly: false,
      method,
    };
    if (!template) return fallback;
    const path = joinRoutePath(template, '');
    const lookup = method === 'HEAD' ? 'GET' : method;
    return (
      this.routes.get(`${method} ${path}`) ??
      this.routes.get(`${lookup} ${path}`) ??
      this.routes.get(`ALL ${path}`) ??
      fallback
    );
  }

  /** Fails startup when a declared route cannot be matched to a registered Fastify route. */
  assertRegistered(isRegistered: (method: string, path: string) => boolean): void {
    for (const [key, metadata] of this.routes) {
      if (!metadata.skip && metadata.policies.length === 0) continue;
      const [method = '', path = ''] = key.split(' ');
      if (!isRegistered(method, path)) {
        throw new Error(`Rate limit route ${key} does not match a registered route`);
      }
    }
  }

  private validate(path: string, metadata: RouteRateLimitMetadata): void {
    if (metadata.skip && (metadata.method !== 'GET' || !RATE_LIMIT_EXEMPT_ROUTES.has(path))) {
      throw new Error(`@SkipRateLimit is not allowed on ${metadata.method} ${path}`);
    }
    for (const id of metadata.policies) {
      const policy = this.registry.get(id);
      if (policy.scope === 'global' || policy.stage === 'service') {
        throw new Error(`@RateLimit('${id}') cannot be declared on ${metadata.method} ${path}`);
      }
    }
  }
}

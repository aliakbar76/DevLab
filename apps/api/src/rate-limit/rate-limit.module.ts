import { Global, Module } from '@nestjs/common';
import { APP_FILTER, DiscoveryModule } from '@nestjs/core';
import { IpRateLimitHook } from './ip-rate-limit.hook';
import { RateLimitExceptionFilter } from './rate-limit-exception.filter';
import { RateLimitIdentityResolver } from './rate-limit-identity.resolver';
import { RateLimitKeyFactory } from './rate-limit-key.factory';
import { RateLimitPolicyRegistry } from './rate-limit-policy.registry';
import { RateLimitRouteResolver } from './rate-limit-route.resolver';
import { rateLimitConfigProvider } from './rate-limit.config';
import { RateLimitGuard } from './rate-limit.guard';
import { RateLimitMetrics } from './rate-limit.metrics';
import { RateLimitService } from './rate-limit.service';
import { RATE_LIMIT_STORAGE } from './rate-limit.storage';
import { RedisRateLimitStorage } from './redis-rate-limit.storage';

@Global()
@Module({
  imports: [DiscoveryModule],
  providers: [
    rateLimitConfigProvider,
    { provide: RATE_LIMIT_STORAGE, useClass: RedisRateLimitStorage },
    RateLimitPolicyRegistry,
    RateLimitIdentityResolver,
    RateLimitKeyFactory,
    RateLimitMetrics,
    RateLimitService,
    RateLimitRouteResolver,
    RateLimitGuard,
    IpRateLimitHook,
    { provide: APP_FILTER, useClass: RateLimitExceptionFilter },
  ],
  exports: [
    RateLimitService,
    RateLimitIdentityResolver,
    RateLimitPolicyRegistry,
    RateLimitKeyFactory,
    RateLimitMetrics,
    RateLimitRouteResolver,
    RateLimitGuard,
    IpRateLimitHook,
  ],
})
export class RateLimitModule {}

import { Inject } from '@nestjs/common';
import { getEnvConfig } from '../config/env';

export const RATE_LIMIT_CONFIG = Symbol('RATE_LIMIT_CONFIG');

export const InjectRateLimitConfig = () => Inject(RATE_LIMIT_CONFIG);

export const rateLimitConfigProvider = {
  provide: RATE_LIMIT_CONFIG,
  useFactory: () => getEnvConfig().rateLimit,
};

import { SetMetadata } from '@nestjs/common';
import type { RateLimitPolicyId } from '../config/rate-limit-policies';

export const RATE_LIMIT_POLICIES_KEY = 'rateLimitPolicies';
export const SKIP_RATE_LIMIT_KEY = 'skipRateLimit';

/** Adds endpoint policies on top of the global ones. Class and handler policies are merged. */
export const RateLimit = (...policies: RateLimitPolicyId[]) =>
  SetMetadata(RATE_LIMIT_POLICIES_KEY, policies);

/** Exempts an allowlisted health route. Startup fails if used anywhere else. */
export const SkipRateLimit = () => SetMetadata(SKIP_RATE_LIMIT_KEY, true);

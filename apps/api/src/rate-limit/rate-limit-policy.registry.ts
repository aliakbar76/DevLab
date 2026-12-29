import { Injectable } from '@nestjs/common';
import type { RateLimitConfig } from '../config/env';
import {
  RATE_LIMIT_POLICIES,
  RATE_LIMIT_POLICY_IDS,
  type RateLimitPolicyDefinition,
  type RateLimitPolicyId,
  type RateLimitQuota,
  type RateLimitStage,
} from '../config/rate-limit-policies';
import { InjectRateLimitConfig } from './rate-limit.config';

export type RateLimitPolicy = RateLimitPolicyDefinition &
  RateLimitQuota & {
    readonly id: RateLimitPolicyId;
    readonly failOpen: boolean;
  };

export type RouteRateLimitMetadata = {
  readonly policies: readonly RateLimitPolicyId[];
  readonly skip: boolean;
  readonly adminOnly: boolean;
  readonly method: string;
};

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

@Injectable()
export class RateLimitPolicyRegistry {
  private readonly policies: ReadonlyMap<RateLimitPolicyId, RateLimitPolicy>;

  constructor(@InjectRateLimitConfig() config: RateLimitConfig) {
    this.policies = new Map(
      RATE_LIMIT_POLICY_IDS.map((id) => {
        const definition = RATE_LIMIT_POLICIES[id];
        return [
          id,
          {
            ...definition,
            ...config.quotas[id],
            id,
            failOpen: !definition.securityCritical && config.generalFailureMode === 'open',
          },
        ];
      }),
    );
  }

  get(id: RateLimitPolicyId): RateLimitPolicy {
    const policy = this.policies.get(id);
    if (!policy) {
      throw new Error(`Unknown rate limit policy: ${String(id)}`);
    }
    return policy;
  }

  /** Global policies always apply; endpoint policies are added on top. */
  resolve(
    stage: Exclude<RateLimitStage, 'service'>,
    route: RouteRateLimitMetadata,
  ): RateLimitPolicy[] {
    if (route.skip) {
      return [];
    }
    const ids = new Set<RateLimitPolicyId>();
    ids.add(stage === 'edge' ? 'global.ip' : 'global.user');
    for (const id of route.policies) {
      if (this.get(id).stage === stage) {
        ids.add(id);
      }
    }
    if (
      stage === 'authenticated' &&
      route.adminOnly &&
      !SAFE_METHODS.has(route.method.toUpperCase())
    ) {
      ids.add('admin.mutation.user');
    }
    return [...ids].map((id) => this.get(id));
  }
}

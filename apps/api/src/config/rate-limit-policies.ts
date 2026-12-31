export type RateLimitDimension = 'ip' | 'user' | 'identifier' | 'account' | 'session';

/**
 * `edge` runs in the Fastify onRequest hook, `authenticated` in RateLimitGuard,
 * and `service` inside the owning domain service.
 */
export type RateLimitStage = 'edge' | 'authenticated' | 'service';

export type RateLimitPolicyDefinition = {
  readonly dimension: RateLimitDimension;
  readonly stage: RateLimitStage;
  readonly scope: 'global' | 'endpoint';
  readonly defaultLimit: number;
  readonly defaultWindowSeconds: number;
  /** Upper bound enforced when NODE_ENV=production. */
  readonly productionMaxLimit: number;
  /** Security-critical policies always fail closed and have a minimum production window. */
  readonly securityCritical: boolean;
};

function policy(
  dimension: RateLimitDimension,
  stage: RateLimitStage,
  defaultLimit: number,
  productionMaxLimit: number,
  options: { scope?: 'global' | 'endpoint'; securityCritical?: boolean } = {},
): RateLimitPolicyDefinition {
  return {
    dimension,
    stage,
    scope: options.scope ?? 'endpoint',
    defaultLimit,
    defaultWindowSeconds: 60,
    productionMaxLimit,
    securityCritical: options.securityCritical ?? true,
  };
}

/** Single source of truth for rate limiting policies and their defaults. */
export const RATE_LIMIT_POLICIES = {
  'global.ip': policy('ip', 'edge', 600, 20_000, { scope: 'global', securityCritical: false }),
  'global.user': policy('user', 'authenticated', 120, 10_000, {
    scope: 'global',
    securityCritical: false,
  }),
  'auth.login.ip': policy('ip', 'edge', 30, 300),
  'auth.login.identifier': policy('identifier', 'service', 5, 20),
  'auth.login.account': policy('account', 'service', 5, 20),
  'auth.register.ip': policy('ip', 'edge', 5, 100),
  'auth.register.identifier': policy('identifier', 'service', 5, 20),
  'auth.refresh.ip': policy('ip', 'edge', 30, 600),
  'auth.refresh.session': policy('session', 'service', 15, 120),
  'auth.csrf.ip': policy('ip', 'edge', 60, 1_200),
  'auth.logout.user': policy('user', 'authenticated', 15, 120),
  'auth.session-revocation.user': policy('user', 'authenticated', 10, 120),
  'admin.mutation.user': policy('user', 'authenticated', 60, 600),
  'profile.write.user': policy('user', 'authenticated', 30, 300),
  'profile.availability.user': policy('user', 'authenticated', 30, 300),
} as const satisfies Record<string, RateLimitPolicyDefinition>;

export type RateLimitPolicyId = keyof typeof RATE_LIMIT_POLICIES;

export const RATE_LIMIT_POLICY_IDS = Object.keys(RATE_LIMIT_POLICIES) as RateLimitPolicyId[];

export type RateLimitQuota = {
  readonly limit: number;
  readonly windowMs: number;
};

export const RATE_LIMIT_BOUNDS = {
  maxLimit: 100_000,
  maxWindowSeconds: 86_400,
  productionMinCriticalWindowSeconds: 10,
} as const;

export function rateLimitEnvNames(id: RateLimitPolicyId): { limit: string; window: string } {
  const stem = `RATE_LIMIT_${id.toUpperCase().replace(/[.-]/g, '_')}`;
  return { limit: `${stem}_LIMIT`, window: `${stem}_WINDOW_SECONDS` };
}

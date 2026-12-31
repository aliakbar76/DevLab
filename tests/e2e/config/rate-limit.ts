import {
  RATE_LIMIT_POLICY_IDS,
  rateLimitEnvNames,
  type RateLimitPolicyId,
} from '../../../apps/api/src/config/rate-limit-policies';

export const E2E_REDIS_CONTAINER = 'devlab-redis-e2e';
export const E2E_REDIS_PORT = 6381;

/** Low quotas and short windows used only by the dedicated rate-limit E2E run. */
export const E2E_RATE_LIMIT_PROFILE: Partial<
  Record<RateLimitPolicyId, { limit: number; windowSeconds: number }>
> = {
  'global.user': { limit: 40, windowSeconds: 8 },
  'auth.login.ip': { limit: 20, windowSeconds: 8 },
  'auth.login.identifier': { limit: 3, windowSeconds: 6 },
  'auth.login.account': { limit: 3, windowSeconds: 6 },
  'auth.register.ip': { limit: 3, windowSeconds: 8 },
  'auth.register.identifier': { limit: 2, windowSeconds: 8 },
  'auth.refresh.ip': { limit: 20, windowSeconds: 8 },
  'auth.refresh.session': { limit: 6, windowSeconds: 6 },
  'auth.logout.user': { limit: 2, windowSeconds: 8 },
};

export function e2eQuota(id: RateLimitPolicyId) {
  const quota = E2E_RATE_LIMIT_PROFILE[id];
  if (!quota) throw new Error(`No E2E quota for ${id}`);
  return quota;
}

export function isRateLimitProfile(): boolean {
  return process.env.E2E_RATE_LIMIT_PROFILE === 'strict';
}

export function e2eRateLimitPrefix(runId: string): string {
  return `e2e-${runId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40)}`;
}

export function buildE2eRateLimitEnv(options: {
  runId: string;
  redisUrl: string;
  hmacSecret: string;
  defaultLimit: number;
}): Record<string, string> {
  const env: Record<string, string> = {
    REDIS_URL: options.redisUrl,
    RATE_LIMIT_HMAC_SECRET: options.hmacSecret,
    RATE_LIMIT_KEY_PREFIX: e2eRateLimitPrefix(options.runId),
    RATE_LIMIT_GENERAL_FAILURE_MODE: 'closed',
    RATE_LIMIT_IPV6_PREFIX_LENGTH: '64',
    REDIS_CONNECT_TIMEOUT_MS: '2000',
    // Functional e2e is fail-closed like production, but a 1s Redis command
    // timeout flakes under parallel browsers. The strict profile keeps 1s.
    REDIS_COMMAND_TIMEOUT_MS: isRateLimitProfile() ? '1000' : '5000',
    TRUSTED_PROXY_CIDRS: '',
  };
  const strict = isRateLimitProfile();
  for (const id of RATE_LIMIT_POLICY_IDS) {
    const names = rateLimitEnvNames(id);
    const quota = strict ? E2E_RATE_LIMIT_PROFILE[id] : undefined;
    env[names.limit] = String(quota?.limit ?? options.defaultLimit);
    env[names.window] = String(quota?.windowSeconds ?? 60);
  }
  return env;
}

export function assertApprovedE2eRedisUrl(raw: string): void {
  const url = new URL(raw);
  const local = url.hostname === '127.0.0.1' || url.hostname === 'localhost';
  if (url.protocol !== 'redis:' || !local || Number(url.port) !== E2E_REDIS_PORT) {
    throw new Error(`E2E REDIS_URL must point to the isolated Redis on port ${E2E_REDIS_PORT}`);
  }
}

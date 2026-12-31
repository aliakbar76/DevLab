import { randomUUID } from 'node:crypto';
import { loadEnvConfig, resetEnvConfigCache } from '../config/env';
import {
  RATE_LIMIT_POLICY_IDS,
  rateLimitEnvNames,
  type RateLimitPolicyId,
} from '../config/rate-limit-policies';

export const DEFAULT_TEST_REDIS_URL = 'redis://:devlab_redis_local@127.0.0.1:6380/1';

const TEST_LIMITS: Partial<Record<RateLimitPolicyId, number>> = {
  'auth.login.identifier': 3,
  'auth.login.account': 3,
  'auth.register.identifier': 3,
};

export function rateLimitOverride(
  id: RateLimitPolicyId,
  limit: number,
  windowSeconds = 60,
): Record<string, string> {
  const names = rateLimitEnvNames(id);
  return { [names.limit]: String(limit), [names.window]: String(windowSeconds) };
}

/** Shared env defaults for API integration tests. */
export function applyAuthTestEnv(overrides: Record<string, string> = {}): void {
  process.env.NODE_ENV = 'test';
  process.env.DATABASE_URL =
    process.env.TEST_DATABASE_URL ??
    'postgresql://devlab:devlab@localhost:5434/devlab_test?schema=public';
  process.env.JWT_SECRET = process.env.JWT_SECRET ?? 'devlab-test-jwt-secret-32chars-min!!';
  process.env.REFRESH_TOKEN_PEPPER =
    process.env.REFRESH_TOKEN_PEPPER ?? 'devlab-test-refresh-pepper-32chars!!';
  process.env.CSRF_SECRET = process.env.CSRF_SECRET ?? 'devlab-test-csrf-secret-32chars-min!!';
  process.env.JWT_ISSUER = 'devlab-api';
  process.env.JWT_AUDIENCE = 'devlab-clients';
  process.env.JWT_ACCESS_TTL_SECONDS = '900';
  process.env.AUTH_SESSION_TTL_SECONDS = '604800';
  process.env.REDIS_URL = process.env.TEST_REDIS_URL ?? DEFAULT_TEST_REDIS_URL;
  process.env.REDIS_CONNECT_TIMEOUT_MS = '2000';
  process.env.REDIS_COMMAND_TIMEOUT_MS = '1000';
  process.env.RATE_LIMIT_HMAC_SECRET = 'devlab-test-rate-limit-hmac-32chars!!';
  process.env.RATE_LIMIT_KEY_PREFIX = `test-${randomUUID().slice(0, 8)}`;
  process.env.RATE_LIMIT_IPV6_PREFIX_LENGTH = '64';
  process.env.RATE_LIMIT_GENERAL_FAILURE_MODE = 'closed';
  process.env.TRUSTED_PROXY_CIDRS = '';
  for (const id of RATE_LIMIT_POLICY_IDS) {
    const names = rateLimitEnvNames(id);
    process.env[names.limit] = String(TEST_LIMITS[id] ?? 1_000);
    process.env[names.window] = '60';
  }
  process.env.WEB_ORIGINS = 'http://localhost:3000';
  process.env.ADMIN_ORIGINS = 'http://localhost:3001';
  process.env.CORS_ORIGINS = 'http://localhost:3000,http://localhost:3001';
  process.env.AUTH_COOKIE_SECURE = 'true';
  process.env.ARGON2_MEMORY_KIB = '19456';
  process.env.ARGON2_TIME_COST = '2';
  process.env.ARGON2_PARALLELISM = '1';
  process.env.PROFILE_STORAGE_DIR =
    process.env.PROFILE_STORAGE_DIR ?? `.data/profile-uploads-test-${randomUUID().slice(0, 8)}`;

  for (const [key, value] of Object.entries(overrides)) {
    process.env[key] = value;
  }

  resetEnvConfigCache();
  loadEnvConfig(process.env);
}

export const TEST_ORIGIN = 'http://localhost:3000';
export const TEST_ADMIN_ORIGIN = 'http://localhost:3001';

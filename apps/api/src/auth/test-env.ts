import { loadEnvConfig, resetEnvConfigCache } from '../config/env';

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
  process.env.AUTH_LOGIN_MAX_ATTEMPTS = '3';
  process.env.AUTH_LOGIN_WINDOW_SECONDS = '60';
  process.env.AUTH_REGISTER_MAX_ATTEMPTS = '3';
  process.env.AUTH_REGISTER_WINDOW_SECONDS = '60';
  process.env.AUTH_REFRESH_MAX_ATTEMPTS = '30';
  process.env.AUTH_REFRESH_WINDOW_SECONDS = '60';
  process.env.WEB_ORIGINS = 'http://localhost:3000';
  process.env.ADMIN_ORIGINS = 'http://localhost:3001';
  process.env.CORS_ORIGINS = 'http://localhost:3000,http://localhost:3001';
  process.env.AUTH_COOKIE_SECURE = 'true';
  process.env.ARGON2_MEMORY_KIB = '19456';
  process.env.ARGON2_TIME_COST = '2';
  process.env.ARGON2_PARALLELISM = '1';

  for (const [key, value] of Object.entries(overrides)) {
    process.env[key] = value;
  }

  resetEnvConfigCache();
  loadEnvConfig(process.env);
}

export const TEST_ORIGIN = 'http://localhost:3000';
export const TEST_ADMIN_ORIGIN = 'http://localhost:3001';

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { z } from 'zod';
import { APPROVED_E2E_DB, DEFAULT_PORTS, E2E_ENV_MARKER } from './constants';
import { assertApprovedE2eDatabaseUrl } from './database-guard';
import { assertApprovedE2eRedisUrl } from './rate-limit';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const E2E_ROOT = path.resolve(__dirname, '..');
export const REPO_ROOT = path.resolve(E2E_ROOT, '../..');

const envSchema = z.object({
  E2E_ENV_MARKER: z.literal(E2E_ENV_MARKER),
  E2E_RUN_MODE: z.enum(['dev', 'prod-smoke']).default('dev'),
  DATABASE_URL: z.string().min(1),
  E2E_PG_HOST: z.string().default(APPROVED_E2E_DB.host),
  E2E_PG_PORT: z.coerce.number().int().positive().default(APPROVED_E2E_DB.port),
  E2E_PG_DATABASE: z.string().default(APPROVED_E2E_DB.database),
  E2E_PG_USER: z.string().default(APPROVED_E2E_DB.user),
  E2E_PG_PASSWORD: z.string().default(APPROVED_E2E_DB.password),
  E2E_PG_BOOTSTRAP_USER: z.string().default('postgres'),
  E2E_PG_BOOTSTRAP_PASSWORD: z.string().default('postgres_e2e_bootstrap'),
  API_PORT: z.coerce.number().int().positive().default(DEFAULT_PORTS.api),
  WEB_PORT: z.coerce.number().int().positive().default(DEFAULT_PORTS.web),
  ADMIN_PORT: z.coerce.number().int().positive().default(DEFAULT_PORTS.admin),
  WEB_URL: z.string().url().default(`http://localhost:${DEFAULT_PORTS.web}`),
  ADMIN_URL: z.string().url().default(`http://localhost:${DEFAULT_PORTS.admin}`),
  API_URL: z.string().url().default(`http://localhost:${DEFAULT_PORTS.api}`),
  NEXT_PUBLIC_API_URL: z.string().url().default(`http://localhost:${DEFAULT_PORTS.api}`),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('test'),
  JWT_SECRET: z.string().min(32),
  JWT_ISSUER: z.string().min(1).default('devlab-api'),
  JWT_AUDIENCE: z.string().min(1).default('devlab-clients'),
  JWT_ACCESS_TTL_SECONDS: z.coerce.number().int().positive().default(900),
  REFRESH_TOKEN_PEPPER: z.string().min(32),
  CSRF_SECRET: z.string().min(32),
  AUTH_SESSION_TTL_SECONDS: z.coerce.number().int().positive().default(604_800),
  WEB_ORIGINS: z.string().min(1).default('http://localhost:3110'),
  ADMIN_ORIGINS: z.string().min(1).default('http://localhost:3111'),
  CORS_ORIGINS: z.string().min(1).default('http://localhost:3110,http://localhost:3111'),
  AUTH_COOKIE_SECURE: z.enum(['true', 'false']).default('true'),
  REDIS_URL: z.string().default('redis://:devlab_redis_e2e@127.0.0.1:6381/0'),
  RATE_LIMIT_HMAC_SECRET: z.string().min(32).default('devlab-e2e-rate-limit-hmac-change-me-32'),
  E2E_RATE_LIMIT: z.coerce.number().int().positive().max(100_000).default(10_000),
  DEV_SEED_PASSWORD: z.string().min(8),
  E2E_EVIDENCE_LABEL: z.string().optional(),
  E2E_WORKERS: z.coerce.number().int().positive().optional(),
  CI: z.string().optional(),
});

export type E2eEnvironment = z.infer<typeof envSchema> & {
  runId: string;
  bootstrapDatabaseUrl: string;
};

function loadDotEnvFiles() {
  const examplePath = path.join(REPO_ROOT, '.env.e2e.example');
  const localPath = path.join(REPO_ROOT, '.env.e2e');

  if (fs.existsSync(localPath)) {
    dotenv.config({ path: localPath, override: true });
  } else if (fs.existsSync(examplePath)) {
    dotenv.config({ path: examplePath, override: true });
  } else {
    throw new Error(
      'Missing E2E environment file. Copy .env.e2e.example to .env.e2e before running Playwright.',
    );
  }
}

export function loadE2eEnvironment(options?: { runId?: string }): E2eEnvironment {
  loadDotEnvFiles();

  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    const details = parsed.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`);
    throw new Error(`Invalid E2E environment:\n${details.join('\n')}`);
  }

  const config = parsed.data;
  assertApprovedE2eRedisUrl(config.REDIS_URL);

  assertApprovedE2eDatabaseUrl({
    databaseUrl: config.DATABASE_URL,
    envMarker: config.E2E_ENV_MARKER,
    expected: {
      host: config.E2E_PG_HOST,
      port: config.E2E_PG_PORT,
      database: config.E2E_PG_DATABASE,
      user: config.E2E_PG_USER,
      password: config.E2E_PG_PASSWORD,
    },
  });

  const runId =
    options?.runId ??
    process.env.E2E_RUN_ID ??
    `r${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

  const bootstrapDatabaseUrl = `postgresql://${encodeURIComponent(config.E2E_PG_BOOTSTRAP_USER)}:${encodeURIComponent(config.E2E_PG_BOOTSTRAP_PASSWORD)}@${config.E2E_PG_HOST}:${config.E2E_PG_PORT}/postgres`;

  return {
    ...config,
    runId,
    bootstrapDatabaseUrl,
  };
}

export function applyE2eEnvToProcess(env: E2eEnvironment) {
  process.env.E2E_ENV_MARKER = env.E2E_ENV_MARKER;
  process.env.E2E_RUN_ID = env.runId;
  process.env.E2E_RUN_MODE = env.E2E_RUN_MODE;
  process.env.DATABASE_URL = env.DATABASE_URL;
  process.env.API_PORT = String(env.API_PORT);
  process.env.WEB_PORT = String(env.WEB_PORT);
  process.env.ADMIN_PORT = String(env.ADMIN_PORT);
  process.env.WEB_URL = env.WEB_URL;
  process.env.ADMIN_URL = env.ADMIN_URL;
  process.env.API_URL = env.API_URL;
  process.env.NEXT_PUBLIC_API_URL = env.NEXT_PUBLIC_API_URL;
  process.env.NODE_ENV = env.NODE_ENV;
  process.env.JWT_SECRET = env.JWT_SECRET;
  process.env.JWT_ISSUER = env.JWT_ISSUER;
  process.env.JWT_AUDIENCE = env.JWT_AUDIENCE;
  process.env.JWT_ACCESS_TTL_SECONDS = String(env.JWT_ACCESS_TTL_SECONDS);
  process.env.REFRESH_TOKEN_PEPPER = env.REFRESH_TOKEN_PEPPER;
  process.env.CSRF_SECRET = env.CSRF_SECRET;
  process.env.AUTH_SESSION_TTL_SECONDS = String(env.AUTH_SESSION_TTL_SECONDS);
  process.env.WEB_ORIGINS = env.WEB_ORIGINS;
  process.env.ADMIN_ORIGINS = env.ADMIN_ORIGINS;
  process.env.CORS_ORIGINS = env.CORS_ORIGINS;
  process.env.AUTH_COOKIE_SECURE = env.AUTH_COOKIE_SECURE;
  process.env.REDIS_URL = env.REDIS_URL;
  process.env.RATE_LIMIT_HMAC_SECRET = env.RATE_LIMIT_HMAC_SECRET;
  process.env.E2E_RATE_LIMIT = String(env.E2E_RATE_LIMIT);
  process.env.DEV_SEED_PASSWORD = env.DEV_SEED_PASSWORD;
  if (env.E2E_EVIDENCE_LABEL) {
    process.env.E2E_EVIDENCE_LABEL = env.E2E_EVIDENCE_LABEL;
  }
}

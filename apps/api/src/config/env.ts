import { z } from 'zod';
import {
  RATE_LIMIT_BOUNDS,
  RATE_LIMIT_POLICIES,
  RATE_LIMIT_POLICY_IDS,
  rateLimitEnvNames,
  type RateLimitPolicyId,
  type RateLimitQuota,
} from './rate-limit-policies';
import { parseTrustedProxies } from './trusted-proxies';

const redisUrlSchema = z.string().refine(
  (value) => {
    try {
      const url = new URL(value);
      return (url.protocol === 'redis:' || url.protocol === 'rediss:') && url.hostname !== '';
    } catch {
      return false;
    }
  },
  { message: 'REDIS_URL must be a redis:// or rediss:// URL' },
);

const rateLimitPolicyEnvShape = Object.fromEntries(
  RATE_LIMIT_POLICY_IDS.flatMap((id) => {
    const names = rateLimitEnvNames(id);
    const definition = RATE_LIMIT_POLICIES[id];
    return [
      [
        names.limit,
        z.coerce
          .number()
          .int()
          .positive()
          .max(RATE_LIMIT_BOUNDS.maxLimit)
          .default(definition.defaultLimit),
      ],
      [
        names.window,
        z.coerce
          .number()
          .int()
          .positive()
          .max(RATE_LIMIT_BOUNDS.maxWindowSeconds)
          .default(definition.defaultWindowSeconds),
      ],
    ];
  }),
);

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    API_PORT: z.coerce.number().int().positive().default(3500),
    DATABASE_URL: z.string().min(1),
    JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
    JWT_ISSUER: z.string().min(1).default('devlab-api'),
    JWT_AUDIENCE: z.string().min(1).default('devlab-clients'),
    JWT_ACCESS_TTL_SECONDS: z.coerce.number().int().positive().default(900),
    REFRESH_TOKEN_PEPPER: z
      .string()
      .min(32, 'REFRESH_TOKEN_PEPPER must be at least 32 characters'),
    CSRF_SECRET: z.string().min(32, 'CSRF_SECRET must be at least 32 characters'),
    AUTH_SESSION_TTL_SECONDS: z.coerce.number().int().positive().default(604_800),
    REDIS_URL: redisUrlSchema,
    REDIS_CONNECT_TIMEOUT_MS: z.coerce.number().int().min(50).max(30_000).default(2_000),
    REDIS_COMMAND_TIMEOUT_MS: z.coerce.number().int().min(10).max(10_000).default(500),
    RATE_LIMIT_KEY_PREFIX: z
      .string()
      .regex(/^[a-zA-Z0-9_-]{1,48}$/, 'RATE_LIMIT_KEY_PREFIX must be 1-48 [a-zA-Z0-9_-]')
      .default('devlab'),
    RATE_LIMIT_HMAC_SECRET: z
      .string()
      .min(32, 'RATE_LIMIT_HMAC_SECRET must be at least 32 characters'),
    RATE_LIMIT_IPV6_PREFIX_LENGTH: z.coerce.number().int().min(32).max(128).default(64),
    /** Applies only to the global policies; security-critical policies always fail closed. */
    RATE_LIMIT_GENERAL_FAILURE_MODE: z.enum(['closed', 'open']).default('closed'),
    RATE_LIMIT_METRICS_INTERVAL_SECONDS: z.coerce.number().int().min(5).max(3_600).default(60),
    RATE_LIMIT_REJECTION_LOG_INTERVAL_SECONDS: z.coerce
      .number()
      .int()
      .min(1)
      .max(3_600)
      .default(10),
    TRUSTED_PROXY_CIDRS: z.string().optional(),
    WEB_ORIGINS: z.string().min(1).default('http://localhost:3000'),
    ADMIN_ORIGINS: z.string().min(1).default('http://localhost:3001'),
    /** Optional explicit CORS allowlist. Defaults to the union of web and admin origins. */
    CORS_ORIGINS: z.string().optional(),
    /**
     * Optional override for Secure cookie flag.
     * When unset: true (Chromium accepts Secure cookies on http://localhost).
     */
    AUTH_COOKIE_SECURE: z
      .enum(['true', 'false'])
      .optional()
      .transform((value) => (value === undefined ? undefined : value === 'true')),
    ARGON2_MEMORY_KIB: z.coerce.number().int().min(19_456).default(19_456),
    ARGON2_TIME_COST: z.coerce.number().int().min(2).default(2),
    ARGON2_PARALLELISM: z.coerce.number().int().min(1).default(1),
    PROFILE_STORAGE_DIR: z.string().min(1).default('.data/profile-uploads'),
  })
  .superRefine((value, ctx) => {
    if (value.REFRESH_TOKEN_PEPPER === value.JWT_SECRET) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['REFRESH_TOKEN_PEPPER'],
        message: 'REFRESH_TOKEN_PEPPER must not equal JWT_SECRET',
      });
    }
    if (value.CSRF_SECRET === value.JWT_SECRET) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['CSRF_SECRET'],
        message: 'CSRF_SECRET must not equal JWT_SECRET',
      });
    }
    if (value.CSRF_SECRET === value.REFRESH_TOKEN_PEPPER) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['CSRF_SECRET'],
        message: 'CSRF_SECRET must not equal REFRESH_TOKEN_PEPPER',
      });
    }
    for (const name of ['JWT_SECRET', 'REFRESH_TOKEN_PEPPER', 'CSRF_SECRET'] as const) {
      if (value.RATE_LIMIT_HMAC_SECRET === value[name]) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['RATE_LIMIT_HMAC_SECRET'],
          message: `RATE_LIMIT_HMAC_SECRET must not equal ${name}`,
        });
      }
    }
    if (value.NODE_ENV === 'production' && URL.canParse(value.REDIS_URL)) {
      const redisUrl = new URL(value.REDIS_URL);
      if (!redisUrl.password) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['REDIS_URL'],
          message: 'REDIS_URL must include credentials in production',
        });
      }
    }
  });

export type RateLimitConfig = {
  readonly keyPrefix: string;
  readonly environment: 'development' | 'test' | 'production';
  readonly hmacSecret: string;
  readonly ipv6PrefixLength: number;
  readonly generalFailureMode: 'closed' | 'open';
  readonly metricsIntervalMs: number;
  readonly rejectionLogIntervalMs: number;
  readonly quotas: Readonly<Record<RateLimitPolicyId, RateLimitQuota>>;
};

export type EnvConfig = z.infer<typeof envSchema> & {
  corsOrigins: string[];
  webOrigins: string[];
  adminOrigins: string[];
  cookieSecure: boolean;
  trustedProxies: string[];
  rateLimit: RateLimitConfig;
};

const rateLimitPolicyEnvSchema = z.object(rateLimitPolicyEnvShape);

function loadRateLimitQuotas(
  env: NodeJS.ProcessEnv,
  nodeEnv: RateLimitConfig['environment'],
): Record<RateLimitPolicyId, RateLimitQuota> {
  const known = new Set(Object.keys(rateLimitPolicyEnvShape));
  const unknown = Object.keys(env).filter(
    (name) => /^RATE_LIMIT_.+_(LIMIT|WINDOW_SECONDS)$/.test(name) && !known.has(name),
  );
  if (unknown.length > 0) {
    throw new Error(`Unknown rate limit configuration: ${unknown.join(', ')}`);
  }

  const parsed = rateLimitPolicyEnvSchema.safeParse(env);
  if (!parsed.success) {
    const details = parsed.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`);
    throw new Error(`Invalid environment configuration:\n${details.join('\n')}`);
  }

  const values = parsed.data as Record<string, number>;
  const quotas = {} as Record<RateLimitPolicyId, RateLimitQuota>;
  for (const id of RATE_LIMIT_POLICY_IDS) {
    const names = rateLimitEnvNames(id);
    const definition = RATE_LIMIT_POLICIES[id];
    const limit = values[names.limit] ?? definition.defaultLimit;
    const windowSeconds = values[names.window] ?? definition.defaultWindowSeconds;

    if (nodeEnv === 'production') {
      if (limit > definition.productionMaxLimit) {
        throw new Error(
          `${names.limit} must be at most ${definition.productionMaxLimit} in production`,
        );
      }
      if (
        definition.securityCritical &&
        windowSeconds < RATE_LIMIT_BOUNDS.productionMinCriticalWindowSeconds
      ) {
        throw new Error(
          `${names.window} must be at least ${RATE_LIMIT_BOUNDS.productionMinCriticalWindowSeconds} in production`,
        );
      }
    }
    quotas[id] = { limit, windowMs: windowSeconds * 1000 };
  }
  return quotas;
}

function parseOriginList(raw: string, label: string): string[] {
  const origins = raw
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);

  if (origins.length === 0 || origins.includes('*')) {
    throw new Error(`${label} must list explicit origins and must not include *`);
  }
  return origins;
}

let cached: EnvConfig | null = null;

export function loadEnvConfig(env: NodeJS.ProcessEnv = process.env): EnvConfig {
  const parsed = envSchema.safeParse(env);

  if (!parsed.success) {
    const details = parsed.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`);
    throw new Error(`Invalid environment configuration:\n${details.join('\n')}`);
  }

  const data = parsed.data;
  const webOrigins = parseOriginList(data.WEB_ORIGINS, 'WEB_ORIGINS');
  const adminOrigins = parseOriginList(data.ADMIN_ORIGINS, 'ADMIN_ORIGINS');
  const overlap = webOrigins.filter((origin) => adminOrigins.includes(origin));
  if (overlap.length > 0) {
    throw new Error(`WEB_ORIGINS and ADMIN_ORIGINS must not overlap: ${overlap.join(', ')}`);
  }

  const derivedCors = [...webOrigins, ...adminOrigins];
  const corsOrigins = data.CORS_ORIGINS
    ? parseOriginList(data.CORS_ORIGINS, 'CORS_ORIGINS')
    : derivedCors;

  for (const origin of derivedCors) {
    if (!corsOrigins.includes(origin)) {
      throw new Error(`CORS_ORIGINS must include trusted app origin ${origin}`);
    }
  }

  const cookieSecure = data.AUTH_COOKIE_SECURE ?? true;

  cached = {
    ...data,
    corsOrigins,
    webOrigins,
    adminOrigins,
    cookieSecure,
    trustedProxies: parseTrustedProxies(data.TRUSTED_PROXY_CIDRS),
    rateLimit: {
      keyPrefix: data.RATE_LIMIT_KEY_PREFIX,
      environment: data.NODE_ENV,
      hmacSecret: data.RATE_LIMIT_HMAC_SECRET,
      ipv6PrefixLength: data.RATE_LIMIT_IPV6_PREFIX_LENGTH,
      generalFailureMode: data.RATE_LIMIT_GENERAL_FAILURE_MODE,
      metricsIntervalMs: data.RATE_LIMIT_METRICS_INTERVAL_SECONDS * 1000,
      rejectionLogIntervalMs: data.RATE_LIMIT_REJECTION_LOG_INTERVAL_SECONDS * 1000,
      quotas: loadRateLimitQuotas(env, data.NODE_ENV),
    },
  };
  return cached;
}

export function getEnvConfig(): EnvConfig {
  if (!cached) {
    return loadEnvConfig();
  }
  return cached;
}

/** Test helper — clears the cached env singleton. */
export function resetEnvConfigCache(): void {
  cached = null;
}

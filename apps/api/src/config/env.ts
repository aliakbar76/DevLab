import { z } from 'zod';

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    API_PORT: z.coerce.number().int().positive().default(4400),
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
    AUTH_LOGIN_MAX_ATTEMPTS: z.coerce.number().int().positive().default(5),
    AUTH_LOGIN_WINDOW_SECONDS: z.coerce.number().int().positive().default(60),
    AUTH_REGISTER_MAX_ATTEMPTS: z.coerce.number().int().positive().default(5),
    AUTH_REGISTER_WINDOW_SECONDS: z.coerce.number().int().positive().default(60),
    AUTH_REFRESH_MAX_ATTEMPTS: z.coerce.number().int().positive().default(30),
    AUTH_REFRESH_WINDOW_SECONDS: z.coerce.number().int().positive().default(60),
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
  });

export type EnvConfig = z.infer<typeof envSchema> & {
  corsOrigins: string[];
  webOrigins: string[];
  adminOrigins: string[];
  cookieSecure: boolean;
};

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

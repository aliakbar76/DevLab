import { parsePhoneNumberFromString } from 'libphonenumber-js';
import { z } from 'zod';

export const AUTH_ERROR_CODES = {
  INVALID_CREDENTIALS: 'INVALID_CREDENTIALS',
  UNAUTHORIZED: 'UNAUTHORIZED',
  FORBIDDEN: 'FORBIDDEN',
  CONFLICT: 'CONFLICT',
  RATE_LIMIT_EXCEEDED: 'RATE_LIMIT_EXCEEDED',
  RATE_LIMIT_UNAVAILABLE: 'RATE_LIMIT_UNAVAILABLE',
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  ACCESS_TOKEN_MISSING: 'ACCESS_TOKEN_MISSING',
  ACCESS_TOKEN_EXPIRED: 'ACCESS_TOKEN_EXPIRED',
  ACCESS_TOKEN_INVALID: 'ACCESS_TOKEN_INVALID',
  REFRESH_TOKEN_MISSING: 'REFRESH_TOKEN_MISSING',
  REFRESH_TOKEN_INVALID: 'REFRESH_TOKEN_INVALID',
  REFRESH_TOKEN_EXPIRED: 'REFRESH_TOKEN_EXPIRED',
  REFRESH_TOKEN_REUSE_DETECTED: 'REFRESH_TOKEN_REUSE_DETECTED',
  SESSION_EXPIRED: 'SESSION_EXPIRED',
  SESSION_REVOKED: 'SESSION_REVOKED',
  CSRF_VALIDATION_FAILED: 'CSRF_VALIDATION_FAILED',
} as const;

/** Header name for session-bound CSRF tokens. */
export const CSRF_HEADER = 'X-CSRF-Token';

export const AUTH_CLIENT_APPS = {
  WEB: 'WEB',
  ADMIN: 'ADMIN',
} as const;

export type AuthClientApp = (typeof AUTH_CLIENT_APPS)[keyof typeof AUTH_CLIENT_APPS];

/** HttpOnly refresh cookie for the web app (API host). */
export const WEB_REFRESH_COOKIE_NAME = 'devlab_web_refresh';

/** HttpOnly refresh cookie for the admin app (API host). */
export const ADMIN_REFRESH_COOKIE_NAME = 'devlab_admin_refresh';

/**
 * @deprecated Use WEB_REFRESH_COOKIE_NAME or ADMIN_REFRESH_COOKIE_NAME.
 * Kept so older references fail loudly toward the web cookie during migration.
 */
export const REFRESH_COOKIE_NAME = WEB_REFRESH_COOKIE_NAME;

export function refreshCookieNameForClient(clientApp: AuthClientApp): string {
  return clientApp === AUTH_CLIENT_APPS.ADMIN
    ? ADMIN_REFRESH_COOKIE_NAME
    : WEB_REFRESH_COOKIE_NAME;
}

export const SESSION_REVOCATION_REASONS = {
  LOGOUT: 'LOGOUT',
  USER_REQUEST: 'USER_REQUEST',
  TOKEN_REUSE: 'TOKEN_REUSE',
  ALL_SESSIONS_REVOKED: 'ALL_SESSIONS_REVOKED',
  SECURITY_EVENT: 'SECURITY_EVENT',
  REPLACED_ON_LOGIN: 'REPLACED_ON_LOGIN',
} as const;

export type SessionRevocationReason =
  (typeof SESSION_REVOCATION_REASONS)[keyof typeof SESSION_REVOCATION_REASONS];

export type AuthErrorCode = (typeof AUTH_ERROR_CODES)[keyof typeof AUTH_ERROR_CODES];

export const USERNAME_MIN_LENGTH = 3;
export const USERNAME_MAX_LENGTH = 32;
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;
export const NAME_MAX_LENGTH = 120;
export const LOGIN_IDENTIFIER_MAX_LENGTH = 254;

/** Usernames must not contain `@` so email vs username lookup stays unambiguous. */
const USERNAME_PATTERN = /^[a-z0-9][a-z0-9._-]*$/;

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function normalizeUsername(username: string): string {
  return username.trim().toLowerCase();
}

export function normalizeMobile(mobile: string): string {
  const parsed = parsePhoneNumberFromString(mobile.trim());
  if (!parsed || !parsed.isValid()) {
    throw new Error('Invalid mobile number');
  }
  return parsed.format('E.164');
}

export function tryNormalizeMobile(mobile: string): string | null {
  try {
    return normalizeMobile(mobile);
  } catch {
    return null;
  }
}

export type LoginIdentifierKind = 'email' | 'username';

export function classifyLoginIdentifier(raw: string): {
  kind: LoginIdentifierKind;
  normalized: string;
} {
  const trimmed = raw.trim();
  if (trimmed.includes('@')) {
    return { kind: 'email', normalized: normalizeEmail(trimmed) };
  }
  return { kind: 'username', normalized: normalizeUsername(trimmed) };
}

export const usernameSchema = z
  .string()
  .trim()
  .min(USERNAME_MIN_LENGTH)
  .max(USERNAME_MAX_LENGTH)
  .transform(normalizeUsername)
  .refine((value) => !value.includes('@'), { message: 'Username must not contain @' })
  .refine((value) => USERNAME_PATTERN.test(value), {
    message: 'Username may only contain lowercase letters, numbers, dots, underscores, and hyphens',
  });

export const emailSchema = z.string().trim().email().max(254).transform(normalizeEmail);

export const mobileSchema = z
  .string()
  .trim()
  .min(1)
  .max(32)
  .superRefine((value, ctx) => {
    const parsed = parsePhoneNumberFromString(value);
    if (!parsed || !parsed.isValid()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Enter a valid international mobile number',
      });
    }
  })
  .transform((value) => normalizeMobile(value));

export const passwordSchema = z
  .string()
  .min(PASSWORD_MIN_LENGTH)
  .max(PASSWORD_MAX_LENGTH);

export const fullNameSchema = z.string().trim().min(1).max(NAME_MAX_LENGTH);

export const loginIdentifierSchema = z
  .string()
  .trim()
  .min(1)
  .max(LOGIN_IDENTIFIER_MAX_LENGTH);

export const loginRequestSchema = z.object({
  identifier: loginIdentifierSchema,
  password: passwordSchema,
});

export type LoginRequest = z.infer<typeof loginRequestSchema>;

export const registerRequestSchema = z
  .object({
    name: fullNameSchema,
    username: usernameSchema,
    email: emailSchema,
    mobile: mobileSchema,
    password: passwordSchema,
    confirmPassword: z.string().min(1).max(PASSWORD_MAX_LENGTH),
  })
  .superRefine((value, ctx) => {
    if (value.password !== value.confirmPassword) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['confirmPassword'],
        message: 'Passwords do not match',
      });
    }
  });

export type RegisterRequest = z.infer<typeof registerRequestSchema>;

export const authenticatedUserSchema = z.object({
  id: z.string().cuid(),
  name: z.string().min(1),
  username: z.string().min(1),
  email: z.string().email(),
  mobile: z.string().nullable(),
  isAdmin: z.boolean(),
});

export type AuthenticatedUser = z.infer<typeof authenticatedUserSchema>;

export const loginResponseSchema = z.object({
  accessToken: z.string().min(1),
  tokenType: z.literal('Bearer'),
  expiresIn: z.number().int().positive(),
  csrfToken: z.string().min(1),
  user: authenticatedUserSchema,
});

export type LoginResponse = z.infer<typeof loginResponseSchema>;

export const refreshResponseSchema = loginResponseSchema;

export type RefreshResponse = z.infer<typeof refreshResponseSchema>;

export const csrfBootstrapResponseSchema = z.object({
  csrfToken: z.string().nullable(),
  authenticated: z.boolean(),
});

export type CsrfBootstrapResponse = z.infer<typeof csrfBootstrapResponseSchema>;

export const registerResponseSchema = z.object({
  user: authenticatedUserSchema,
});

export type RegisterResponse = z.infer<typeof registerResponseSchema>;

export const currentUserResponseSchema = authenticatedUserSchema;

export type CurrentUserResponse = z.infer<typeof currentUserResponseSchema>;

export const authSessionStatusSchema = z.enum(['active', 'expired', 'revoked']);

export type AuthSessionStatus = z.infer<typeof authSessionStatusSchema>;

export const authSessionSchema = z.object({
  id: z.string().cuid(),
  createdAt: z.string().datetime(),
  lastUsedAt: z.string().datetime(),
  expiresAt: z.string().datetime(),
  deviceLabel: z.string().nullable(),
  userAgent: z.string().nullable(),
  current: z.boolean(),
  status: authSessionStatusSchema,
});

export type AuthSessionView = z.infer<typeof authSessionSchema>;

export const authSessionsResponseSchema = z.object({
  sessions: z.array(authSessionSchema),
});

export type AuthSessionsResponse = z.infer<typeof authSessionsResponseSchema>;

export const authErrorSchema = z.object({
  statusCode: z.number().int(),
  code: z.nativeEnum(AUTH_ERROR_CODES),
  message: z.string(),
  requestId: z.string().min(1).optional(),
});

export type AuthError = z.infer<typeof authErrorSchema>;

export const rateLimitErrorSchema = z.object({
  statusCode: z.literal(429),
  code: z.literal(AUTH_ERROR_CODES.RATE_LIMIT_EXCEEDED),
  message: z.string(),
  /** Whole seconds to wait before retrying. */
  retryAfter: z.number().int().positive(),
  requestId: z.string().min(1).optional(),
});

export type RateLimitError = z.infer<typeof rateLimitErrorSchema>;

export const rateLimitUnavailableErrorSchema = z.object({
  statusCode: z.literal(503),
  code: z.literal(AUTH_ERROR_CODES.RATE_LIMIT_UNAVAILABLE),
  message: z.string(),
  requestId: z.string().min(1).optional(),
});

export type RateLimitUnavailableError = z.infer<typeof rateLimitUnavailableErrorSchema>;

/** Error codes that indicate the access token may be refreshed. */
export const REFRESHABLE_AUTH_ERROR_CODES = new Set<AuthErrorCode>([
  AUTH_ERROR_CODES.ACCESS_TOKEN_MISSING,
  AUTH_ERROR_CODES.ACCESS_TOKEN_EXPIRED,
  AUTH_ERROR_CODES.ACCESS_TOKEN_INVALID,
]);

import { z } from 'zod';
import { AUTH_ERROR_CODES } from './auth.js';
import { PROFILE_ERROR_CODES } from './profile-policy.js';

/** Shared HTTP request-id header. Fastify `request.id` is the source of truth. */
export const REQUEST_ID_HEADER = 'X-Request-Id';

/**
 * Incoming request IDs are accepted only when they are short and header-safe.
 * Anything else is replaced with a generated ID.
 */
export const REQUEST_ID_PATTERN = /^[A-Za-z0-9._-]{8,128}$/;

/** Generic API codes. Auth, profile, and rate-limit codes stay in their own modules. */
export const API_ERROR_CODES = {
  NOT_FOUND: 'NOT_FOUND',
  PROJECT_NOT_FOUND: 'PROJECT_NOT_FOUND',
  TASK_NOT_FOUND: 'TASK_NOT_FOUND',
  USER_NOT_FOUND: 'USER_NOT_FOUND',
  ASSIGNEE_NOT_MEMBER: 'ASSIGNEE_NOT_MEMBER',
  PAYLOAD_TOO_LARGE: 'PAYLOAD_TOO_LARGE',
  MALFORMED_REQUEST: 'MALFORMED_REQUEST',
  UNSUPPORTED_MEDIA_TYPE: 'UNSUPPORTED_MEDIA_TYPE',
  INTERNAL_ERROR: 'INTERNAL_ERROR',
  SERVICE_UNAVAILABLE: 'SERVICE_UNAVAILABLE',
  BAD_REQUEST: 'BAD_REQUEST',
} as const;

export type ApiErrorCode = (typeof API_ERROR_CODES)[keyof typeof API_ERROR_CODES];

/** Field-level codes used for translation. Raw Zod issues never leave the API. */
export const FIELD_ERROR_CODES = {
  REQUIRED: 'REQUIRED',
  TOO_SHORT: 'TOO_SHORT',
  TOO_LONG: 'TOO_LONG',
  INVALID: 'INVALID',
  INVALID_TYPE: 'INVALID_TYPE',
  UNKNOWN_FIELD: 'UNKNOWN_FIELD',
  VALIDATION_ERROR: 'VALIDATION_ERROR',
} as const;

export type FieldErrorCode = (typeof FIELD_ERROR_CODES)[keyof typeof FIELD_ERROR_CODES];

export const FIELD_ERROR_PARAM_KEYS = ['min', 'max', 'path'] as const;
export type FieldErrorParamKey = (typeof FIELD_ERROR_PARAM_KEYS)[number];

export type FieldErrorParams = {
  min?: string | number;
  max?: string | number;
  path?: string;
};

export const fieldErrorParamsSchema = z
  .object({
    min: z.union([z.string(), z.number()]).optional(),
    max: z.union([z.string(), z.number()]).optional(),
    path: z.string().optional(),
  })
  .strict();

export const apiFieldErrorSchema = z.object({
  path: z.string(),
  code: z.string(),
  message: z.string(),
  params: fieldErrorParamsSchema.optional(),
});

export type ApiFieldError = z.infer<typeof apiFieldErrorSchema>;

/** Record form accepted during client migration. Canonical wire shape is the array. */
export const fieldErrorRecordSchema = z.record(z.array(z.string()));

export const apiErrorEnvelopeSchema = z.object({
  statusCode: z.number().int(),
  code: z.string().min(1),
  message: z.string(),
  requestId: z.string().min(1),
  fieldErrors: z.array(apiFieldErrorSchema).optional(),
  retryAfter: z.number().int().positive().optional(),
});

export type ApiErrorEnvelope = z.infer<typeof apiErrorEnvelopeSchema>;

export const KNOWN_API_ERROR_CODES = {
  ...AUTH_ERROR_CODES,
  ...PROFILE_ERROR_CODES,
  ...API_ERROR_CODES,
} as const;

export function isSafeRequestId(value: unknown): value is string {
  return typeof value === 'string' && REQUEST_ID_PATTERN.test(value);
}

export function isApiErrorEnvelope(value: unknown): value is ApiErrorEnvelope {
  return apiErrorEnvelopeSchema.safeParse(value).success;
}

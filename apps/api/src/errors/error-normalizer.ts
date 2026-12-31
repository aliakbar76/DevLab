import { HttpException, HttpStatus } from '@nestjs/common';
import {
  API_ERROR_CODES,
  AUTH_ERROR_CODES,
  FIELD_ERROR_CODES,
  PROFILE_ERROR_CODES,
  type ApiErrorEnvelope,
  type ApiFieldError,
  type FieldErrorParams,
} from '@devlab/contracts';
import { Prisma } from '@devlab/database';
import type { FastifyRequest } from 'fastify';
import { ZodValidationException } from 'nestjs-zod';
import type { ZodIssue } from 'zod';
import { isRateLimitHttpException } from '../rate-limit/rate-limit.exception';

export type NormalizedError = {
  statusCode: number;
  body: ApiErrorEnvelope | Record<string, unknown>;
  headers: Record<string, string>;
  operational: boolean;
  unexpected: boolean;
};

const GENERIC_MESSAGES: Record<string, string> = {
  [API_ERROR_CODES.NOT_FOUND]: 'Resource not found',
  [API_ERROR_CODES.PROJECT_NOT_FOUND]: 'Project not found',
  [API_ERROR_CODES.TASK_NOT_FOUND]: 'Task not found',
  [API_ERROR_CODES.USER_NOT_FOUND]: 'User not found',
  [API_ERROR_CODES.ASSIGNEE_NOT_MEMBER]: 'Assignee is not a member of this project',
  [API_ERROR_CODES.PAYLOAD_TOO_LARGE]: 'Request payload is too large',
  [API_ERROR_CODES.MALFORMED_REQUEST]: 'Malformed request',
  [API_ERROR_CODES.UNSUPPORTED_MEDIA_TYPE]: 'Unsupported media type',
  [API_ERROR_CODES.INTERNAL_ERROR]: 'Internal server error',
  [API_ERROR_CODES.SERVICE_UNAVAILABLE]: 'Service temporarily unavailable',
  [API_ERROR_CODES.BAD_REQUEST]: 'Bad request',
  [AUTH_ERROR_CODES.VALIDATION_ERROR]: 'Validation failed',
};

export function normalizeException(
  exception: unknown,
  request: Pick<FastifyRequest, 'id' | 'url'>,
): NormalizedError {
  const requestId = String(request.id);
  const health = healthPassThrough(exception, request.url);
  if (health) return health;

  if (isRateLimitHttpException(exception)) {
    return {
      statusCode: exception.getStatus(),
      body: { ...exception.body, requestId },
      headers: exception.headers(),
      operational: false,
      unexpected: false,
    };
  }

  if (exception instanceof ZodValidationException) {
    return jsonError(
      400,
      AUTH_ERROR_CODES.VALIDATION_ERROR,
      'Validation failed',
      requestId,
      zodIssuesToFieldErrors(exception.getZodError().issues),
    );
  }

  if (exception instanceof HttpException) {
    return normalizeHttpException(exception, requestId);
  }

  if (exception instanceof Prisma.PrismaClientKnownRequestError) {
    return jsonError(500, API_ERROR_CODES.INTERNAL_ERROR, GENERIC_MESSAGES[API_ERROR_CODES.INTERNAL_ERROR]!, requestId, undefined, true);
  }

  if (exception instanceof SyntaxError) {
    return jsonError(
      400,
      API_ERROR_CODES.MALFORMED_REQUEST,
      GENERIC_MESSAGES[API_ERROR_CODES.MALFORMED_REQUEST]!,
      requestId,
    );
  }

  const fastify = normalizeFastifyError(exception, requestId);
  if (fastify) return fastify;

  return jsonError(
    500,
    API_ERROR_CODES.INTERNAL_ERROR,
    GENERIC_MESSAGES[API_ERROR_CODES.INTERNAL_ERROR]!,
    requestId,
    undefined,
    true,
  );
}

function healthPassThrough(
  exception: unknown,
  url: string | undefined,
): NormalizedError | null {
  if (!url?.startsWith('/health')) return null;
  if (!(exception instanceof HttpException)) return null;
  const response = exception.getResponse();
  if (typeof response !== 'object' || response === null) return null;
  const body = response as Record<string, unknown>;
  if (body.status !== 'unavailable' || typeof body.checks !== 'object') return null;
    return {
      statusCode: exception.getStatus(),
      body,
      headers: { 'Cache-Control': 'no-store' },
      operational: true,
      unexpected: false,
    };
}

function normalizeHttpException(exception: HttpException, requestId: string): NormalizedError {
  const statusCode = exception.getStatus();
  const response = exception.getResponse();

  if (typeof response === 'object' && response !== null) {
    const payload = response as Record<string, unknown>;
    if (typeof payload.code === 'string' && payload.code.length > 0) {
      const fieldErrors = readFieldErrors(payload.fieldErrors);
      const retryAfter =
        typeof payload.retryAfter === 'number' && payload.retryAfter > 0
          ? Math.ceil(payload.retryAfter)
          : undefined;
      return {
        statusCode,
        body: {
          statusCode,
          code: payload.code,
          message: typeof payload.message === 'string' ? payload.message : exception.message,
          requestId,
          ...(fieldErrors ? { fieldErrors } : {}),
          ...(retryAfter ? { retryAfter } : {}),
        },
        headers: defaultHeaders(statusCode, retryAfter),
        operational: false,
        unexpected: statusCode >= 500,
      };
    }
  }

  const mapped = mapLegacyHttpException(statusCode, exception.message, response);
  return jsonError(mapped.statusCode, mapped.code, mapped.message, requestId);
}

function mapLegacyHttpException(
  statusCode: number,
  exceptionMessage: string,
  response: string | object,
): { statusCode: number; code: string; message: string } {
  const text =
    typeof response === 'string'
      ? response
      : typeof response === 'object' &&
          response !== null &&
          'message' in response &&
          typeof (response as { message: unknown }).message === 'string'
        ? (response as { message: string }).message
        : exceptionMessage;

  if (statusCode === 404) {
    if (text === 'Project not found') {
      return { statusCode, code: API_ERROR_CODES.PROJECT_NOT_FOUND, message: text };
    }
    if (text === 'Task not found') {
      return { statusCode, code: API_ERROR_CODES.TASK_NOT_FOUND, message: text };
    }
    if (text === 'User not found') {
      return { statusCode, code: API_ERROR_CODES.USER_NOT_FOUND, message: text };
    }
    if (text === 'Assignee is not a member of this project') {
      return { statusCode, code: API_ERROR_CODES.ASSIGNEE_NOT_MEMBER, message: text };
    }
    return { statusCode, code: API_ERROR_CODES.NOT_FOUND, message: GENERIC_MESSAGES[API_ERROR_CODES.NOT_FOUND]! };
  }
  if (statusCode === 401) {
    return { statusCode, code: AUTH_ERROR_CODES.UNAUTHORIZED, message: 'Unauthorized' };
  }
  if (statusCode === 403) {
    return { statusCode, code: AUTH_ERROR_CODES.FORBIDDEN, message: 'Forbidden' };
  }
  if (statusCode === 409) {
    return { statusCode, code: AUTH_ERROR_CODES.CONFLICT, message: 'Conflict' };
  }
  if (statusCode === 413) {
    return {
      statusCode,
      code: API_ERROR_CODES.PAYLOAD_TOO_LARGE,
      message: GENERIC_MESSAGES[API_ERROR_CODES.PAYLOAD_TOO_LARGE]!,
    };
  }
  if (statusCode === 415) {
    return {
      statusCode,
      code: API_ERROR_CODES.UNSUPPORTED_MEDIA_TYPE,
      message: GENERIC_MESSAGES[API_ERROR_CODES.UNSUPPORTED_MEDIA_TYPE]!,
    };
  }
  if (statusCode === 400) {
    if (/json|unexpected token|unexpected end/i.test(text)) {
      return {
        statusCode,
        code: API_ERROR_CODES.MALFORMED_REQUEST,
        message: GENERIC_MESSAGES[API_ERROR_CODES.MALFORMED_REQUEST]!,
      };
    }
    return { statusCode, code: API_ERROR_CODES.BAD_REQUEST, message: GENERIC_MESSAGES[API_ERROR_CODES.BAD_REQUEST]! };
  }
  if (statusCode >= 500) {
    return {
      statusCode: 500,
      code: API_ERROR_CODES.INTERNAL_ERROR,
      message: GENERIC_MESSAGES[API_ERROR_CODES.INTERNAL_ERROR]!,
    };
  }
  return {
    statusCode,
    code: API_ERROR_CODES.BAD_REQUEST,
    message: GENERIC_MESSAGES[API_ERROR_CODES.BAD_REQUEST]!,
  };
}

function normalizeFastifyError(exception: unknown, requestId: string): NormalizedError | null {
  if (!exception || typeof exception !== 'object') return null;
  const error = exception as { code?: string; statusCode?: number; name?: string };
  const code = error.code ?? '';
  const status = error.statusCode;

  if (
    code === 'FST_ERR_CTP_INVALID_JSON_BODY' ||
    code === 'FST_ERR_CTP_EMPTY_JSON_BODY' ||
    code === 'FST_ERR_CTP_INVALID_CONTENT_LENGTH'
  ) {
    return jsonError(400, API_ERROR_CODES.MALFORMED_REQUEST, GENERIC_MESSAGES[API_ERROR_CODES.MALFORMED_REQUEST]!, requestId);
  }
  if (code === 'FST_ERR_CTP_INVALID_MEDIA_TYPE' || status === HttpStatus.UNSUPPORTED_MEDIA_TYPE) {
    return jsonError(
      415,
      API_ERROR_CODES.UNSUPPORTED_MEDIA_TYPE,
      GENERIC_MESSAGES[API_ERROR_CODES.UNSUPPORTED_MEDIA_TYPE]!,
      requestId,
    );
  }
  if (
    code === 'FST_ERR_CTP_BODY_TOO_LARGE' ||
    code === 'FST_REQ_FILE_TOO_LARGE' ||
    code === 'FST_FILES_LIMIT' ||
    code === 'FST_PARTS_LIMIT' ||
    code === 'FST_FIELDS_LIMIT' ||
    status === 413
  ) {
    return jsonError(
      413,
      API_ERROR_CODES.PAYLOAD_TOO_LARGE,
      GENERIC_MESSAGES[API_ERROR_CODES.PAYLOAD_TOO_LARGE]!,
      requestId,
    );
  }
  if (code.startsWith('FST_') && (status === 400 || status === undefined)) {
    return jsonError(400, API_ERROR_CODES.MALFORMED_REQUEST, GENERIC_MESSAGES[API_ERROR_CODES.MALFORMED_REQUEST]!, requestId);
  }
  return null;
}

export function zodIssuesToFieldErrors(issues: ZodIssue[]): ApiFieldError[] {
  return issues.map((issue) => {
    const path = issue.path.map(String).join('.');
    const mapped = mapZodIssue(issue);
    return {
      path,
      code: mapped.code,
      message: mapped.message,
      ...(mapped.params ? { params: mapped.params } : {}),
    };
  });
}

function mapZodIssue(issue: ZodIssue): { code: string; message: string; params?: FieldErrorParams } {
  if (issue.code === 'unrecognized_keys') {
    return { code: FIELD_ERROR_CODES.UNKNOWN_FIELD, message: 'Unknown field' };
  }
  if (issue.code === 'invalid_type' && issue.received === 'undefined') {
    return { code: FIELD_ERROR_CODES.REQUIRED, message: 'Required' };
  }
  if (issue.code === 'too_small') {
    return {
      code: issue.minimum === 1 && issue.type === 'string' ? FIELD_ERROR_CODES.REQUIRED : FIELD_ERROR_CODES.TOO_SHORT,
      message: 'Value is too short',
      params: { min: Number(issue.minimum) },
    };
  }
  if (issue.code === 'too_big') {
    return {
      code: FIELD_ERROR_CODES.TOO_LONG,
      message: 'Value is too long',
      params: { max: Number(issue.maximum) },
    };
  }
  if (issue.code === 'invalid_type') {
    return { code: FIELD_ERROR_CODES.INVALID_TYPE, message: 'Invalid value' };
  }
  return { code: FIELD_ERROR_CODES.INVALID, message: 'Invalid value' };
}

function readFieldErrors(value: unknown): ApiFieldError[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const mapped: ApiFieldError[] = [];
  for (const item of value) {
    if (!item || typeof item !== 'object') continue;
    const field = item as Record<string, unknown>;
    if (typeof field.path !== 'string' || typeof field.code !== 'string') continue;
    mapped.push({
      path: field.path,
      code: field.code,
      message: typeof field.message === 'string' ? field.message : 'Invalid value',
    });
  }
  return mapped.length > 0 ? mapped : undefined;
}

function jsonError(
  statusCode: number,
  code: string,
  message: string,
  requestId: string,
  fieldErrors?: ApiFieldError[],
  unexpected = false,
): NormalizedError {
  return {
    statusCode,
    body: {
      statusCode,
      code,
      message,
      requestId,
      ...(fieldErrors ? { fieldErrors } : {}),
    },
    headers: defaultHeaders(statusCode),
    operational: false,
    unexpected: unexpected || statusCode >= 500,
  };
}

function defaultHeaders(statusCode: number, retryAfter?: number): Record<string, string> {
  const headers: Record<string, string> = {};
  if (statusCode >= 400) {
    headers['Cache-Control'] = 'no-store';
  }
  if (retryAfter) {
    headers['Retry-After'] = String(retryAfter);
  }
  return headers;
}

export { PROFILE_ERROR_CODES };

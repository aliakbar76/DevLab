import { NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { API_ERROR_CODES, AUTH_ERROR_CODES, FIELD_ERROR_CODES } from '@devlab/contracts';
import { Prisma } from '@devlab/database';
import { ZodValidationException } from 'nestjs-zod';
import { ZodError } from 'zod';
import { normalizeException, zodIssuesToFieldErrors } from '../src/errors/error-normalizer';
import { sanitizeLogDetails, routeTemplate } from '../src/errors/log-redaction';
import { resolveRequestId } from '../src/errors/request-id';
import { RateLimitException } from '../src/rate-limit/rate-limit.exception';

const request = { id: 'req-unit-0001', url: '/projects' };

describe('error normalizer', () => {
  it('keeps structured HttpException codes and adds requestId', () => {
    const normalized = normalizeException(
      new NotFoundException({
        statusCode: 404,
        code: API_ERROR_CODES.PROJECT_NOT_FOUND,
        message: 'Project not found',
      }),
      request,
    );
    expect(normalized.body).toMatchObject({
      statusCode: 404,
      code: API_ERROR_CODES.PROJECT_NOT_FOUND,
      requestId: 'req-unit-0001',
    });
  });

  it('maps legacy project 404 messages to a stable code', () => {
    const normalized = normalizeException(new NotFoundException('Project not found'), request);
    expect(normalized.body).toMatchObject({
      code: API_ERROR_CODES.PROJECT_NOT_FOUND,
      message: 'Project not found',
    });
  });

  it('converts Zod issues to typed fieldErrors without raw issues', () => {
    const error = new ZodError([
      {
        code: 'too_big',
        maximum: 120,
        type: 'string',
        inclusive: true,
        exact: false,
        message: 'String must contain at most 120 character(s)',
        path: ['name'],
      },
    ]);
    const normalized = normalizeException(new ZodValidationException(error), request);
    expect(normalized.body).toMatchObject({
      statusCode: 400,
      code: AUTH_ERROR_CODES.VALIDATION_ERROR,
      requestId: 'req-unit-0001',
    });
    expect(normalized.body).not.toHaveProperty('errors');
    expect((normalized.body as { fieldErrors: unknown }).fieldErrors).toEqual([
      {
        path: 'name',
        code: FIELD_ERROR_CODES.TOO_LONG,
        message: 'Value is too long',
        params: { max: 120 },
      },
    ]);
    expect(zodIssuesToFieldErrors(error.issues)[0]?.code).toBe(FIELD_ERROR_CODES.TOO_LONG);
  });

  it('maps Fastify parser failures', () => {
    expect(
      normalizeException({ code: 'FST_ERR_CTP_INVALID_JSON_BODY', statusCode: 400 }, request).body,
    ).toMatchObject({ statusCode: 400, code: API_ERROR_CODES.MALFORMED_REQUEST });
    expect(
      normalizeException({ code: 'FST_ERR_CTP_BODY_TOO_LARGE', statusCode: 413 }, request).body,
    ).toMatchObject({ statusCode: 413, code: API_ERROR_CODES.PAYLOAD_TOO_LARGE });
    expect(
      normalizeException({ statusCode: 415, message: 'Unsupported Media Type' }, request).body,
    ).toMatchObject({ statusCode: 415, code: API_ERROR_CODES.UNSUPPORTED_MEDIA_TYPE });
  });

  it('hides unknown and Prisma failures behind INTERNAL_ERROR', () => {
    const prismaError = new Prisma.PrismaClientKnownRequestError('Unique constraint', {
      code: 'P2002',
      clientVersion: 'test',
    });
    expect(normalizeException(prismaError, request).body).toMatchObject({
      statusCode: 500,
      code: API_ERROR_CODES.INTERNAL_ERROR,
      message: 'Internal server error',
    });
    expect(normalizeException(new Error('SELECT * FROM users'), request).body).toMatchObject({
      code: API_ERROR_CODES.INTERNAL_ERROR,
    });
    expect(JSON.stringify(normalizeException(new Error('SELECT * FROM users'), request).body)).not.toContain(
      'SELECT',
    );
  });

  it('preserves health readiness bodies', () => {
    const normalized = normalizeException(
      new ServiceUnavailableException({
        status: 'unavailable',
        checks: { database: 'down', redis: 'up' },
      }),
      { id: 'health-1', url: '/health/ready' },
    );
    expect(normalized.operational).toBe(true);
    expect(normalized.statusCode).toBe(503);
    expect(normalized.body).toEqual({
      status: 'unavailable',
      checks: { database: 'down', redis: 'up' },
    });
  });

  it('preserves GET /health unavailability bodies', () => {
    const normalized = normalizeException(
      new ServiceUnavailableException({
        status: 'unavailable',
        checks: { database: 'down' },
      }),
      { id: 'health-2', url: '/health' },
    );
    expect(normalized.operational).toBe(true);
    expect(normalized.statusCode).toBe(503);
    expect(normalized.body).toEqual({
      status: 'unavailable',
      checks: { database: 'down' },
    });
  });

  it('adds requestId to rate-limit envelopes', () => {
    const normalized = normalizeException(
      new RateLimitException(9_000),
      request,
    );
    expect(normalized.body).toMatchObject({
      code: AUTH_ERROR_CODES.RATE_LIMIT_EXCEEDED,
      requestId: 'req-unit-0001',
    });
  });
});

describe('request id and log redaction', () => {
  it('accepts only safe incoming request ids', () => {
    expect(
      resolveRequestId({
        headers: { 'x-request-id': 'safe-id-01' },
      } as never),
    ).toBe('safe-id-01');
    expect(
      resolveRequestId({
        headers: { 'x-request-id': 'bad id' },
      } as never),
    ).not.toBe('bad id');
  });

  it('drops secrets from structured log details', () => {
    expect(
      sanitizeLogDetails({
        requestId: 'req-1',
        authorization: 'Bearer secret',
        password: 'nope',
        statusCode: 500,
      }),
    ).toEqual({ requestId: 'req-1', statusCode: 500 });
    expect(routeTemplate({ routeOptions: { url: '/projects/:id' } })).toBe('/projects/:id');
  });
});

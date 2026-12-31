import { describe, expect, it } from 'vitest';
import {
  API_ERROR_CODES,
  FIELD_ERROR_CODES,
  apiErrorEnvelopeSchema,
  isSafeRequestId,
} from './errors.js';
import { AUTH_ERROR_CODES } from './auth.js';

describe('api error envelope', () => {
  it('accepts a complete typed envelope', () => {
    const parsed = apiErrorEnvelopeSchema.parse({
      statusCode: 400,
      code: API_ERROR_CODES.MALFORMED_REQUEST,
      message: 'Malformed request',
      requestId: 'req-12345678',
      fieldErrors: [
        {
          path: 'name',
          code: FIELD_ERROR_CODES.TOO_LONG,
          message: 'Too long',
          params: { max: 120 },
        },
      ],
    });
    expect(parsed.fieldErrors?.[0]?.params?.max).toBe(120);
  });

  it('keeps existing auth codes valid as envelope codes', () => {
    expect(
      apiErrorEnvelopeSchema.parse({
        statusCode: 401,
        code: AUTH_ERROR_CODES.INVALID_CREDENTIALS,
        message: 'Invalid credentials',
        requestId: 'abc_def-12',
      }).code,
    ).toBe(AUTH_ERROR_CODES.INVALID_CREDENTIALS);
  });

  it('rejects unsafe request ids', () => {
    expect(isSafeRequestId('short')).toBe(false);
    expect(isSafeRequestId('has space id')).toBe(false);
    expect(isSafeRequestId('valid-id_01')).toBe(true);
  });
});

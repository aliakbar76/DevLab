import type { OpenAPIObject } from '@nestjs/swagger';
import { REQUEST_ID_HEADER } from '@devlab/contracts';

export const API_ERROR_ENVELOPE_REF = { $ref: '#/components/schemas/ApiErrorEnvelope' };

export const REQUEST_ID_RESPONSE_HEADER = {
  [REQUEST_ID_HEADER]: {
    description: 'Request correlation id',
    schema: { type: 'string' },
  },
};

export const HEALTH_UNAVAILABLE_SCHEMA = {
  type: 'object',
  required: ['status', 'checks'],
  properties: {
    status: { type: 'string', enum: ['unavailable'] },
    checks: {
      type: 'object',
      additionalProperties: { type: 'string', enum: ['up', 'down'] },
    },
  },
};

export function ensureApiErrorSchemas(document: OpenAPIObject): void {
  document.components ??= {};
  document.components.schemas ??= {};
  document.components.schemas.ApiErrorEnvelope = {
    type: 'object',
    required: ['statusCode', 'code', 'message', 'requestId'],
    properties: {
      statusCode: { type: 'integer' },
      code: { type: 'string' },
      message: { type: 'string' },
      requestId: { type: 'string' },
      retryAfter: { type: 'integer', minimum: 1, description: 'Seconds to wait' },
      fieldErrors: {
        type: 'array',
        items: {
          type: 'object',
          required: ['path', 'code', 'message'],
          properties: {
            path: { type: 'string' },
            code: { type: 'string' },
            message: { type: 'string' },
            params: {
              type: 'object',
              additionalProperties: false,
              properties: {
                min: { oneOf: [{ type: 'string' }, { type: 'number' }] },
                max: { oneOf: [{ type: 'string' }, { type: 'number' }] },
                path: { type: 'string' },
              },
            },
          },
        },
      },
    },
  };
  document.components.schemas.HealthUnavailable = HEALTH_UNAVAILABLE_SCHEMA;
}

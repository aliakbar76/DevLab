import type { OpenAPIObject } from '@nestjs/swagger';
import { AUTH_ERROR_CODES, REQUEST_ID_HEADER } from '@devlab/contracts';
import { RATE_LIMIT_EXEMPT_ROUTES } from './rate-limit-route.resolver';

const METHODS = ['get', 'put', 'post', 'delete', 'patch', 'head', 'options'] as const;

export function documentRateLimitResponses(document: OpenAPIObject): OpenAPIObject {
  document.components ??= {};
  document.components.schemas = {
    ...document.components.schemas,
    RateLimitError: {
      type: 'object',
      required: ['statusCode', 'code', 'message', 'retryAfter', 'requestId'],
      properties: {
        statusCode: { type: 'integer', enum: [429] },
        code: { type: 'string', enum: [AUTH_ERROR_CODES.RATE_LIMIT_EXCEEDED] },
        message: { type: 'string' },
        retryAfter: { type: 'integer', minimum: 1, description: 'Seconds to wait' },
        requestId: { type: 'string' },
      },
    },
    RateLimitUnavailableError: {
      type: 'object',
      required: ['statusCode', 'code', 'message', 'requestId'],
      properties: {
        statusCode: { type: 'integer', enum: [503] },
        code: { type: 'string', enum: [AUTH_ERROR_CODES.RATE_LIMIT_UNAVAILABLE] },
        message: { type: 'string' },
        requestId: { type: 'string' },
      },
    },
  };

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

  for (const [path, item] of Object.entries(document.paths)) {
    if (RATE_LIMIT_EXEMPT_ROUTES.has(path)) continue;
    for (const method of METHODS) {
      const operation = item[method];
      if (!operation) continue;
      operation.responses['4XX'] ??= {
        description: 'Client or authorization error',
        headers: {
          [REQUEST_ID_HEADER]: { schema: { type: 'string' } },
        },
        content: {
          'application/json': { schema: { $ref: '#/components/schemas/ApiErrorEnvelope' } },
        },
      };
      operation.responses['429'] = {
        description: 'Rate limit exceeded',
        headers: {
          'Retry-After': {
            description: 'Seconds to wait before retrying',
            schema: { type: 'integer', minimum: 1 },
          },
        },
        content: {
          'application/json': { schema: { $ref: '#/components/schemas/RateLimitError' } },
        },
      };
      operation.responses['503'] ??= {
        description: 'Rate limiting is temporarily unavailable',
        content: {
          'application/json': {
            schema: { $ref: '#/components/schemas/RateLimitUnavailableError' },
          },
        },
      };
    }
  }
  return document;
}

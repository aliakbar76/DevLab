import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule, type OpenAPIObject } from '@nestjs/swagger';
import { ensureApiErrorSchemas } from './api-error.openapi';
import { documentRateLimitResponses } from '../rate-limit/rate-limit.openapi';

export const swaggerConfig = new DocumentBuilder()
  .setTitle('DevLab API')
  .setDescription(
    'DevLab REST API with short-lived JWT access tokens, rotating HttpOnly refresh-token families, and CSRF protection. Refresh tokens are never returned in JSON bodies.',
  )
  .setVersion('0.3.0')
  .addBearerAuth(
    {
      type: 'http',
      scheme: 'bearer',
      bearerFormat: 'JWT',
      description: 'JWT access token from POST /auth/login or POST /auth/refresh',
    },
    'bearer',
  )
  .build();

export function documentApiContract(document: OpenAPIObject): OpenAPIObject {
  ensureApiErrorSchemas(document);
  return documentRateLimitResponses(document);
}

export function buildOpenApiDocument(app: INestApplication): OpenAPIObject {
  return documentApiContract(SwaggerModule.createDocument(app, swaggerConfig));
}

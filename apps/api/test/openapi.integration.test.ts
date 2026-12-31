import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { createAuthTestApp } from '../src/auth/create-test-app';
import { applyAuthTestEnv } from '../src/auth/test-env';
import { ENDPOINT_STATUS_CATALOG } from '../src/openapi/endpoint-status.catalog';
import { buildOpenApiDocument } from '../src/openapi/swagger';

describe('OpenAPI status contract', () => {
  let app: NestFastifyApplication;

  beforeAll(async () => {
    const { config: loadDotenv } = await import('dotenv');
    const { resolve } = await import('node:path');
    loadDotenv({ path: resolve(process.cwd(), '../../.env') });
    loadDotenv({ path: resolve(process.cwd(), '.env') });
    applyAuthTestEnv({ API_PORT: '4021' });
    app = await createAuthTestApp();
  });

  afterAll(async () => {
    await app?.close();
  });

  it('documents every catalogued success and error status for all 35 endpoints', () => {
    const document = buildOpenApiDocument(app);
    expect(ENDPOINT_STATUS_CATALOG).toHaveLength(35);

    const documented = new Set<string>();
    for (const endpoint of ENDPOINT_STATUS_CATALOG) {
      const operation = document.paths[endpoint.path]?.[endpoint.method];
      expect(operation, `${endpoint.method.toUpperCase()} ${endpoint.path}`).toBeDefined();
      const responses = operation?.responses ?? {};
      expect(responses[String(endpoint.success)], `${endpoint.method} ${endpoint.path} success`).toBeDefined();
      for (const status of endpoint.errors) {
        expect(
          responses[String(status)],
          `${endpoint.method.toUpperCase()} ${endpoint.path} ${status}`,
        ).toBeDefined();
      }
      expect(responses['4XX']).toBeUndefined();
      documented.add(`${endpoint.method} ${endpoint.path}`);
    }

    const swaggerOps: string[] = [];
    for (const [path, item] of Object.entries(document.paths)) {
      for (const method of ['get', 'post', 'patch', 'delete'] as const) {
        if (item[method]) swaggerOps.push(`${method} ${path}`);
      }
    }
    expect(swaggerOps.sort()).toEqual([...documented].sort());
  });
});

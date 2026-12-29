import type { Type } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { AppModule } from '../app.module';
import { configureApp, createFastifyAdapter } from '../bootstrap';
import { getEnvConfig } from '../config/env';

export async function createAuthTestApp(
  options: { controllers?: Type[] } = {},
): Promise<NestFastifyApplication> {
  const env = getEnvConfig();
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
    controllers: options.controllers ?? [],
  }).compile();

  const app = moduleRef.createNestApplication<NestFastifyApplication>(
    createFastifyAdapter(env, { logger: false }),
  );
  await configureApp(app, env);
  await app.init();
  await app.getHttpAdapter().getInstance().ready();
  return app;
}

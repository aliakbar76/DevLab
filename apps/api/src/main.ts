import { config as loadDotenv } from 'dotenv';
import { resolve } from 'node:path';
import { NestFactory } from '@nestjs/core';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { configureApp, createFastifyAdapter } from './bootstrap';
import { loadEnvConfig } from './config/env';
import { buildOpenApiDocument } from './openapi/swagger';

loadDotenv({ path: resolve(process.cwd(), '.env') });
loadDotenv({ path: resolve(process.cwd(), '../../.env') });

async function bootstrap() {
  const env = loadEnvConfig();

  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    createFastifyAdapter(env, { logger: true }),
  );
  app.enableShutdownHooks();
  await configureApp(app, env);

  SwaggerModule.setup('docs', app, buildOpenApiDocument(app));

  await app.listen(env.API_PORT, '0.0.0.0');
}

void bootstrap();

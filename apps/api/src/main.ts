import { config as loadDotenv } from 'dotenv';
import { resolve } from 'node:path';
import cookie from '@fastify/cookie';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { loadEnvConfig } from './config/env';

loadDotenv({ path: resolve(process.cwd(), '.env') });
loadDotenv({ path: resolve(process.cwd(), '../../.env') });

async function bootstrap() {
  const env = loadEnvConfig();

  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    new FastifyAdapter({ logger: true }),
  );

  await app.register(cookie);

  const allowedOrigins = new Set(env.corsOrigins);
  app.enableCors({
    origin: (origin, callback) => {
      // Never throw here — untrusted origins are denied without ACAO.
      // Cookie-authenticated routes still enforce Origin via CSRF checks (401).
      if (!origin) {
        callback(null, true);
        return;
      }
      callback(null, allowedOrigins.has(origin));
    },
    credentials: true,
    methods: ['GET', 'HEAD', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-CSRF-Token'],
  });

  const swaggerConfig = new DocumentBuilder()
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

  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('docs', app, document);

  await app.listen(env.API_PORT, '0.0.0.0');
}

void bootstrap();

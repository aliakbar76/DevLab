import cookie from '@fastify/cookie';
import multipart from '@fastify/multipart';
import {
  PROFILE_MULTIPART_MAX_BYTES,
  PROFILE_MULTIPART_MAX_FILES,
  PROFILE_MULTIPART_MAX_FIELDS,
  PROFILE_MULTIPART_MAX_PARTS,
  PROFILE_RESUME_MAX_BYTES,
  REQUEST_ID_HEADER,
} from '@devlab/contracts';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import type { IncomingMessage } from 'node:http';
import type { FastifyRequest } from 'fastify';
import type { EnvConfig } from './config/env';
import { registerFastifyErrorHandler } from './errors/fastify-error.hook';
import { resolveRequestId } from './errors/request-id';
import { IpRateLimitHook } from './rate-limit/ip-rate-limit.hook';

export function createFastifyAdapter(env: EnvConfig, options: { logger: boolean }) {
  return new FastifyAdapter({
    logger: options.logger,
    trustProxy: env.trustedProxies.length > 0 ? env.trustedProxies : false,
    bodyLimit: PROFILE_MULTIPART_MAX_BYTES,
    genReqId: (request: IncomingMessage) => resolveRequestId(request),
    requestIdHeader: false,
    allowErrorHandlerOverride: true,
  });
}

function isMalformedPreflight(request: FastifyRequest): boolean {
  return (
    request.method === 'OPTIONS' &&
    (!request.headers.origin || !request.headers['access-control-request-method'])
  );
}

export async function configureApp(app: NestFastifyApplication, env: EnvConfig): Promise<void> {
  await app.register(cookie);
  await app.register(multipart, {
    throwFileSizeLimit: true,
    limits: {
      files: PROFILE_MULTIPART_MAX_FILES,
      fields: PROFILE_MULTIPART_MAX_FIELDS,
      parts: PROFILE_MULTIPART_MAX_PARTS,
      fileSize: PROFILE_RESUME_MAX_BYTES,
      fieldSize: 16_384,
    },
  });

  const allowedOrigins = new Set(env.corsOrigins);
  const corsOptions = {
    origin: (
      origin: string | undefined,
      callback: (error: Error | null, allow: boolean) => void,
    ) => {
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
    allowedHeaders: ['Content-Type', 'Authorization', 'X-CSRF-Token', REQUEST_ID_HEADER],
    exposedHeaders: ['Retry-After', REQUEST_ID_HEADER],
  };
  const deferredOptions = { ...corsOptions, preflight: false };

  // Malformed preflights skip the CORS short-circuit so the IP limiter sees them.
  const corsDelegator = (
    request: FastifyRequest,
    callback: (error: null, options: typeof corsOptions) => void,
  ) => {
    callback(null, isMalformedPreflight(request) ? deferredOptions : corsOptions);
  };
  app.enableCors({ delegator: corsDelegator });

  const fastify = app.getHttpAdapter().getInstance();
  app.get(IpRateLimitHook).register(fastify);
  fastify.addHook('onRequest', async (request, reply) => {
    const origin = request.headers.origin;
    if (isMalformedPreflight(request) && (!origin || allowedOrigins.has(origin))) {
      return reply
        .status(400)
        .header(REQUEST_ID_HEADER, String(request.id))
        .type('text/plain')
        .send('Invalid Preflight Request');
    }
  });
  fastify.addHook('onSend', async (request, reply, payload) => {
    if (!reply.hasHeader(REQUEST_ID_HEADER)) {
      reply.header(REQUEST_ID_HEADER, String(request.id));
    }
    return payload;
  });
  fastify.addHook('onReady', async () => {
    registerFastifyErrorHandler(fastify);
  });
}

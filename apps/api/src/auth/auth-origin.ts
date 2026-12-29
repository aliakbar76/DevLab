import { UnauthorizedException } from '@nestjs/common';
import { AUTH_CLIENT_APPS, AUTH_ERROR_CODES, type AuthClientApp } from '@devlab/contracts';
import { getEnvConfig } from '../config/env';

export function headerValue(
  headers: Record<string, string | string[] | undefined>,
  name: string,
): string | undefined {
  const raw = headers[name] ?? headers[name.toLowerCase()];
  if (Array.isArray(raw)) {
    return raw[0];
  }
  return raw;
}

export function requestOrigin(
  headers: Record<string, string | string[] | undefined>,
): string | undefined {
  const origin = headerValue(headers, 'origin');
  if (origin) {
    return origin;
  }
  const referer = headerValue(headers, 'referer');
  if (!referer) {
    return undefined;
  }
  try {
    return new URL(referer).origin;
  } catch {
    return undefined;
  }
}

export function resolveClientApp(
  headers: Record<string, string | string[] | undefined>,
): AuthClientApp {
  const origin = requestOrigin(headers);
  const config = getEnvConfig();
  if (origin && config.webOrigins.includes(origin)) {
    return AUTH_CLIENT_APPS.WEB;
  }
  if (origin && config.adminOrigins.includes(origin)) {
    return AUTH_CLIENT_APPS.ADMIN;
  }
  throw new UnauthorizedException({
    statusCode: 401,
    code: AUTH_ERROR_CODES.CSRF_VALIDATION_FAILED,
    message: 'Unauthorized',
  });
}

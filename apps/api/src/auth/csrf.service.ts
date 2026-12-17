import { Injectable, UnauthorizedException } from '@nestjs/common';
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { AUTH_ERROR_CODES } from '@devlab/contracts';
import { getEnvConfig } from '../config/env';

const CSRF_TOKEN_BYTE_LENGTH = 32;
const CSRF_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

@Injectable()
export class CsrfService {
  private get pepper(): Buffer {
    return Buffer.from(getEnvConfig().REFRESH_TOKEN_PEPPER, 'utf8');
  }

  generate(): string {
    return randomBytes(CSRF_TOKEN_BYTE_LENGTH).toString('base64url');
  }

  digest(token: string): string {
    return createHmac('sha256', this.pepper).update(`csrf:${token}`, 'utf8').digest('hex');
  }

  validateFormat(token: string): boolean {
    return CSRF_TOKEN_PATTERN.test(token);
  }

  verify(rawToken: string | undefined, expectedHash: string): void {
    if (!rawToken || !this.validateFormat(rawToken)) {
      throw new UnauthorizedException({
        statusCode: 401,
        code: AUTH_ERROR_CODES.CSRF_VALIDATION_FAILED,
        message: 'Unauthorized',
      });
    }
    const actual = Buffer.from(this.digest(rawToken), 'utf8');
    const expected = Buffer.from(expectedHash, 'utf8');
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
      throw new UnauthorizedException({
        statusCode: 401,
        code: AUTH_ERROR_CODES.CSRF_VALIDATION_FAILED,
        message: 'Unauthorized',
      });
    }
  }

  /**
   * Require a trusted Origin (preferred) or Referer host against the CORS allowlist.
   * Rejects missing/untrusted origins for cookie-authenticated mutations and login.
   */
  assertTrustedOrigin(headers: Record<string, string | string[] | undefined>): void {
    const origins = getEnvConfig().corsOrigins;
    const origin = headerValue(headers, 'origin');
    if (origin) {
      if (!origins.includes(origin)) {
        throw new UnauthorizedException({
          statusCode: 401,
          code: AUTH_ERROR_CODES.CSRF_VALIDATION_FAILED,
          message: 'Unauthorized',
        });
      }
      return;
    }

    const referer = headerValue(headers, 'referer');
    if (referer) {
      try {
        const refererOrigin = new URL(referer).origin;
        if (origins.includes(refererOrigin)) {
          return;
        }
      } catch {
        // fall through
      }
    }

    throw new UnauthorizedException({
      statusCode: 401,
      code: AUTH_ERROR_CODES.CSRF_VALIDATION_FAILED,
      message: 'Unauthorized',
    });
  }

  /** Login CSRF: trusted origin + JSON content type (blocks cross-site form posts). */
  assertLoginRequestContract(headers: Record<string, string | string[] | undefined>): void {
    this.assertTrustedOrigin(headers);
    const contentType = headerValue(headers, 'content-type')?.toLowerCase() ?? '';
    if (!contentType.startsWith('application/json')) {
      throw new UnauthorizedException({
        statusCode: 401,
        code: AUTH_ERROR_CODES.CSRF_VALIDATION_FAILED,
        message: 'Unauthorized',
      });
    }
  }
}

function headerValue(
  headers: Record<string, string | string[] | undefined>,
  name: string,
): string | undefined {
  const raw = headers[name] ?? headers[name.toLowerCase()];
  if (Array.isArray(raw)) {
    return raw[0];
  }
  return raw;
}

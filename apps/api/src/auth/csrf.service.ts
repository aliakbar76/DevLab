import { Injectable, UnauthorizedException } from '@nestjs/common';
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { AUTH_ERROR_CODES, type AuthClientApp } from '@devlab/contracts';
import { getEnvConfig } from '../config/env';
import { headerValue } from './auth-origin';

const CSRF_NONCE_BYTE_LENGTH = 16;
const CSRF_TOKEN_PATTERN = /^[0-9]+\.[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]{43}$/;

export type CsrfBinding = {
  sessionId: string;
  clientApp: AuthClientApp;
  generation: number;
};

@Injectable()
export class CsrfService {
  private get secret(): Buffer {
    return Buffer.from(getEnvConfig().CSRF_SECRET, 'utf8');
  }

  issue(binding: CsrfBinding): string {
    const nonce = randomBytes(CSRF_NONCE_BYTE_LENGTH).toString('base64url');
    const mac = this.mac(binding, nonce);
    return `${binding.generation}.${nonce}.${mac}`;
  }

  validateFormat(token: string): boolean {
    return CSRF_TOKEN_PATTERN.test(token);
  }

  verify(rawToken: string | undefined, binding: CsrfBinding): void {
    if (!rawToken || !this.validateFormat(rawToken)) {
      this.reject();
    }

    const [generationRaw, nonce, presentedMac] = rawToken.split('.');
    const generation = Number(generationRaw);
    if (!Number.isInteger(generation) || generation !== binding.generation || !nonce || !presentedMac) {
      this.reject();
    }

    const expectedMac = this.mac(binding, nonce);
    const actual = Buffer.from(presentedMac, 'utf8');
    const expected = Buffer.from(expectedMac, 'utf8');
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
      this.reject();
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
        this.reject();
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

    this.reject();
  }

  /** Login/register CSRF: trusted origin + JSON content type (blocks cross-site form posts). */
  assertLoginRequestContract(headers: Record<string, string | string[] | undefined>): void {
    this.assertTrustedOrigin(headers);
    const contentType = headerValue(headers, 'content-type')?.toLowerCase() ?? '';
    if (!contentType.startsWith('application/json')) {
      this.reject();
    }
  }

  private mac(binding: CsrfBinding, nonce: string): string {
    return createHmac('sha256', this.secret)
      .update(
        `csrf:v1:${binding.sessionId}:${binding.clientApp}:${binding.generation}:${nonce}`,
        'utf8',
      )
      .digest('base64url');
  }

  private reject(): never {
    throw new UnauthorizedException({
      statusCode: 401,
      code: AUTH_ERROR_CODES.CSRF_VALIDATION_FAILED,
      message: 'Unauthorized',
    });
  }
}

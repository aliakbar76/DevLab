import { Injectable, UnauthorizedException } from '@nestjs/common';
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { AUTH_ERROR_CODES } from '@devlab/contracts';
import { getEnvConfig } from '../config/env';

/** 32 bytes → 256 bits of entropy; encoded as base64url (~43 chars). */
export const REFRESH_TOKEN_BYTE_LENGTH = 32;
const REFRESH_TOKEN_BASE64URL_PATTERN = /^[A-Za-z0-9_-]{43}$/;

@Injectable()
export class RefreshTokenService {
  private get pepper(): Buffer {
    return Buffer.from(getEnvConfig().REFRESH_TOKEN_PEPPER, 'utf8');
  }

  generate(): string {
    return randomBytes(REFRESH_TOKEN_BYTE_LENGTH).toString('base64url');
  }

  validateFormat(token: string): boolean {
    return REFRESH_TOKEN_BASE64URL_PATTERN.test(token);
  }

  digest(token: string): string {
    if (!this.validateFormat(token)) {
      throw new UnauthorizedException({
        statusCode: 401,
        code: AUTH_ERROR_CODES.REFRESH_TOKEN_INVALID,
        message: 'Unauthorized',
      });
    }
    return createHmac('sha256', this.pepper).update(token, 'utf8').digest('hex');
  }

  digestOrNull(token: string): string | null {
    if (!this.validateFormat(token)) {
      return null;
    }
    return createHmac('sha256', this.pepper).update(token, 'utf8').digest('hex');
  }

  /** Constant-time compare of digests (hex strings). */
  digestsEqual(a: string, b: string): boolean {
    const left = Buffer.from(a, 'utf8');
    const right = Buffer.from(b, 'utf8');
    if (left.length !== right.length) {
      return false;
    }
    return timingSafeEqual(left, right);
  }
}

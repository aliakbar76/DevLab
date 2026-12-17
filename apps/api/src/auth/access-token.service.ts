import { Injectable, UnauthorizedException } from '@nestjs/common';
import { createSecretKey, randomUUID } from 'node:crypto';
import { AUTH_ERROR_CODES } from '@devlab/contracts';
import { SignJWT, jwtVerify, errors as JoseErrors } from 'jose';
import { getEnvConfig } from '../config/env';

export type AccessTokenClaims = {
  sub: string;
  sid: string;
  iss: string;
  aud: string;
  iat: number;
  exp: number;
  jti: string;
};

@Injectable()
export class AccessTokenService {
  private get config() {
    return getEnvConfig();
  }

  private get secret() {
    return createSecretKey(Buffer.from(this.config.JWT_SECRET, 'utf8'));
  }

  async sign(input: {
    userId: string;
    sessionId: string;
  }): Promise<{ accessToken: string; expiresIn: number; jti: string }> {
    const expiresIn = this.config.JWT_ACCESS_TTL_SECONDS;
    const jti = randomUUID();
    const accessToken = await new SignJWT({ sid: input.sessionId })
      .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
      .setSubject(input.userId)
      .setIssuer(this.config.JWT_ISSUER)
      .setAudience(this.config.JWT_AUDIENCE)
      .setIssuedAt()
      .setExpirationTime(`${expiresIn}s`)
      .setJti(jti)
      .sign(this.secret);

    return { accessToken, expiresIn, jti };
  }

  async verify(token: string): Promise<AccessTokenClaims> {
    try {
      const { payload } = await jwtVerify(token, this.secret, {
        algorithms: ['HS256'],
        issuer: this.config.JWT_ISSUER,
        audience: this.config.JWT_AUDIENCE,
      });

      if (
        typeof payload.sub !== 'string' ||
        typeof payload.iss !== 'string' ||
        typeof payload.jti !== 'string' ||
        typeof payload.iat !== 'number' ||
        typeof payload.exp !== 'number' ||
        typeof payload.sid !== 'string'
      ) {
        throw new UnauthorizedException({
          statusCode: 401,
          code: AUTH_ERROR_CODES.ACCESS_TOKEN_INVALID,
          message: 'Unauthorized',
        });
      }

      const aud = Array.isArray(payload.aud) ? payload.aud[0] : payload.aud;
      if (typeof aud !== 'string') {
        throw new UnauthorizedException({
          statusCode: 401,
          code: AUTH_ERROR_CODES.ACCESS_TOKEN_INVALID,
          message: 'Unauthorized',
        });
      }

      return {
        sub: payload.sub,
        sid: payload.sid,
        iss: payload.iss,
        aud,
        iat: payload.iat,
        exp: payload.exp,
        jti: payload.jti,
      };
    } catch (error) {
      if (error instanceof UnauthorizedException) {
        throw error;
      }
      if (error instanceof JoseErrors.JWTExpired) {
        throw new UnauthorizedException({
          statusCode: 401,
          code: AUTH_ERROR_CODES.ACCESS_TOKEN_EXPIRED,
          message: 'Unauthorized',
        });
      }
      if (
        error instanceof JoseErrors.JWTInvalid ||
        error instanceof JoseErrors.JWSSignatureVerificationFailed ||
        error instanceof JoseErrors.JOSEError
      ) {
        throw new UnauthorizedException({
          statusCode: 401,
          code: AUTH_ERROR_CODES.ACCESS_TOKEN_INVALID,
          message: 'Unauthorized',
        });
      }
      throw new UnauthorizedException({
        statusCode: 401,
        code: AUTH_ERROR_CODES.ACCESS_TOKEN_INVALID,
        message: 'Unauthorized',
      });
    }
  }
}

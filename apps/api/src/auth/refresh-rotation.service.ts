import { Injectable, UnauthorizedException } from '@nestjs/common';
import {
  AUTH_ERROR_CODES,
  SESSION_REVOCATION_REASONS,
  type AuthClientApp,
} from '@devlab/contracts';
import { Prisma, type AuthSession, type User } from '@devlab/database';
import { PrismaService } from '../prisma/prisma.service';
import { RateLimitIdentityResolver } from '../rate-limit/rate-limit-identity.resolver';
import { RateLimitService } from '../rate-limit/rate-limit.service';
import { AuthSessionService } from './auth-session.service';
import { CsrfService } from './csrf.service';
import { RefreshTokenService } from './refresh-token.service';
import { logAuthSecurityEvent } from './auth-security-log';

const MAX_ROTATION_ATTEMPTS = 3;

type LockedTokenRow = {
  token_id: string;
  session_id: string;
  generation: number;
  consumed_at: Date | null;
  token_revoked_at: Date | null;
  token_expires_at: Date;
  user_id: string;
  client_app: AuthClientApp;
  current_generation: number;
  session_expires_at: Date;
  session_revoked_at: Date | null;
};

export type RotationSuccess = {
  session: AuthSession;
  user: User;
  refreshToken: string;
  csrfToken: string;
};

type RotationOutcome =
  | { kind: 'success'; result: RotationSuccess }
  | { kind: 'reuse' }
  | { kind: 'csrf' }
  | { kind: 'invalid'; code: string };

@Injectable()
export class RefreshRotationService {
  /** Test-only failure injector used to prove transaction rollback. */
  failAfterConsumeForTests = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly sessions: AuthSessionService,
    private readonly refreshTokens: RefreshTokenService,
    private readonly csrf: CsrfService,
    private readonly rateLimit: RateLimitService,
    private readonly rateLimitIdentity: RateLimitIdentityResolver,
  ) {}

  async rotate(input: {
    refreshToken: string;
    csrfToken: string | undefined;
    clientApp: AuthClientApp;
    requestId?: string;
  }): Promise<RotationSuccess> {
    if (!this.refreshTokens.validateFormat(input.refreshToken)) {
      throw unauthorized(AUTH_ERROR_CODES.REFRESH_TOKEN_INVALID);
    }

    const tokenHash = this.refreshTokens.digest(input.refreshToken);
    let lastError: unknown;
    let sessionCharged = false;
    const chargeSession = async (sessionId: string) => {
      if (sessionCharged) {
        return;
      }
      await this.rateLimit.enforce(
        [
          {
            policy: 'auth.refresh.session',
            identity: this.rateLimitIdentity.session(sessionId),
          },
        ],
        input.requestId,
      );
      sessionCharged = true;
    };

    for (let attempt = 1; attempt <= MAX_ROTATION_ATTEMPTS; attempt += 1) {
      try {
        const outcome = await this.prisma.$transaction(
          (tx) => this.rotateInTransaction(tx, tokenHash, input, chargeSession),
          { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
        );
        return this.finish(outcome, input.clientApp);
      } catch (error) {
        lastError = error;
        if (!isRetryableConflict(error) || attempt === MAX_ROTATION_ATTEMPTS) {
          throw error;
        }
        logAuthSecurityEvent('auth.refresh.conflict', {
          clientApp: input.clientApp,
          attempt,
        });
      }
    }

    throw lastError;
  }

  private async rotateInTransaction(
    tx: Prisma.TransactionClient,
    tokenHash: string,
    input: { csrfToken: string | undefined; clientApp: AuthClientApp },
    chargeSession: (sessionId: string) => Promise<void>,
  ): Promise<RotationOutcome> {
    const locked = await lockTokenAndSession(tx, tokenHash);
    if (!locked || locked.client_app !== input.clientApp) {
      return { kind: 'invalid', code: AUTH_ERROR_CODES.REFRESH_TOKEN_INVALID };
    }

    try {
      this.csrf.verify(input.csrfToken, {
        sessionId: locked.session_id,
        clientApp: locked.client_app,
        generation: locked.generation,
      });
    } catch {
      return { kind: 'csrf' };
    }

    if (locked.session_revoked_at) {
      return { kind: 'invalid', code: AUTH_ERROR_CODES.SESSION_REVOKED };
    }
    if (locked.session_expires_at.getTime() <= Date.now()) {
      return { kind: 'invalid', code: AUTH_ERROR_CODES.SESSION_EXPIRED };
    }
    if (locked.token_expires_at.getTime() <= Date.now()) {
      return { kind: 'invalid', code: AUTH_ERROR_CODES.REFRESH_TOKEN_EXPIRED };
    }
    if (locked.token_revoked_at) {
      return { kind: 'invalid', code: AUTH_ERROR_CODES.SESSION_REVOKED };
    }

    // Throwing here rolls back before any reuse detection or consumption.
    await chargeSession(locked.session_id);

    if (locked.consumed_at) {
      await revokeFamily(tx, locked.session_id, SESSION_REVOCATION_REASONS.TOKEN_REUSE);
      return { kind: 'reuse' };
    }

    const consumed = await tx.refreshToken.updateMany({
      where: {
        id: locked.token_id,
        consumedAt: null,
        revokedAt: null,
      },
      data: { consumedAt: new Date() },
    });

    if (consumed.count !== 1) {
      const current = await tx.refreshToken.findUnique({ where: { id: locked.token_id } });
      if (current?.consumedAt) {
        await revokeFamily(tx, locked.session_id, SESSION_REVOCATION_REASONS.TOKEN_REUSE);
        return { kind: 'reuse' };
      }
      return { kind: 'invalid', code: AUTH_ERROR_CODES.REFRESH_TOKEN_INVALID };
    }

    if (this.failAfterConsumeForTests) {
      throw new Error('simulated rotation failure');
    }

    const nextGeneration = locked.generation + 1;
    const successorRaw = this.refreshTokens.generate();
    await tx.refreshToken.create({
      data: {
        sessionId: locked.session_id,
        tokenHash: this.refreshTokens.digest(successorRaw),
        generation: nextGeneration,
        parentTokenId: locked.token_id,
        expiresAt: locked.session_expires_at,
      },
    });

    const session = await tx.authSession.update({
      where: { id: locked.session_id },
      data: {
        currentGeneration: nextGeneration,
        lastUsedAt: new Date(),
      },
      include: { user: true },
    });

    if (!session.user.passwordHash) {
      throw unauthorized(AUTH_ERROR_CODES.UNAUTHORIZED);
    }

    const csrfToken = this.csrf.issue({
      sessionId: session.id,
      clientApp: session.clientApp,
      generation: session.currentGeneration,
    });

    return {
      kind: 'success',
      result: {
        session,
        user: session.user,
        refreshToken: successorRaw,
        csrfToken,
      },
    };
  }

  private finish(outcome: RotationOutcome, clientApp: AuthClientApp): RotationSuccess {
    if (outcome.kind === 'success') {
      logAuthSecurityEvent('auth.refresh.rotated', {
        sessionId: outcome.result.session.id,
        userId: outcome.result.user.id,
        clientApp,
        generation: outcome.result.session.currentGeneration,
      });
      return outcome.result;
    }
    if (outcome.kind === 'reuse') {
      logAuthSecurityEvent('auth.refresh.reuse_detected', { clientApp });
      throw unauthorized(AUTH_ERROR_CODES.REFRESH_TOKEN_REUSE_DETECTED);
    }
    if (outcome.kind === 'csrf') {
      logAuthSecurityEvent('auth.csrf.rejected', { clientApp, surface: 'refresh' });
      throw unauthorized(AUTH_ERROR_CODES.CSRF_VALIDATION_FAILED);
    }
    throw unauthorized(outcome.code);
  }
}

async function lockTokenAndSession(
  tx: Prisma.TransactionClient,
  tokenHash: string,
): Promise<LockedTokenRow | null> {
  const rows = await tx.$queryRaw<LockedTokenRow[]>`
    SELECT
      rt.id AS token_id,
      rt."sessionId" AS session_id,
      rt.generation AS generation,
      rt."consumedAt" AS consumed_at,
      rt."revokedAt" AS token_revoked_at,
      rt."expiresAt" AS token_expires_at,
      s."userId" AS user_id,
      s."clientApp"::text AS client_app,
      s."currentGeneration" AS current_generation,
      s."expiresAt" AS session_expires_at,
      s."revokedAt" AS session_revoked_at
    FROM "RefreshToken" rt
    INNER JOIN "AuthSession" s ON s.id = rt."sessionId"
    WHERE rt."tokenHash" = ${tokenHash}
    FOR UPDATE OF rt, s
  `;
  return rows[0] ?? null;
}

async function revokeFamily(
  tx: Prisma.TransactionClient,
  sessionId: string,
  reason: string,
): Promise<void> {
  const now = new Date();
  await tx.authSession.updateMany({
    where: { id: sessionId, revokedAt: null },
    data: { revokedAt: now, revocationReason: reason },
  });
  await tx.refreshToken.updateMany({
    where: { sessionId, revokedAt: null },
    data: { revokedAt: now, revocationReason: reason },
  });
}

function unauthorized(code: string): UnauthorizedException {
  return new UnauthorizedException({
    statusCode: 401,
    code,
    message: 'Unauthorized',
  });
}

function isRetryableConflict(error: unknown): boolean {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    return error.code === 'P2034' || error.code === 'P2002';
  }
  if (typeof error === 'object' && error !== null && 'code' in error) {
    const code = String((error as { code: unknown }).code);
    return code === '40001' || code === '40P01';
  }
  return false;
}

import { Injectable, UnauthorizedException } from '@nestjs/common';
import {
  AUTH_ERROR_CODES,
  SESSION_REVOCATION_REASONS,
  type AuthClientApp,
  type AuthSessionStatus,
  type AuthSessionView,
  type SessionRevocationReason,
} from '@devlab/contracts';
import type { AuthSession, User } from '@devlab/database';
import { getEnvConfig } from '../config/env';
import { PrismaService } from '../prisma/prisma.service';
import { CsrfService } from './csrf.service';
import { RefreshTokenService } from './refresh-token.service';
import { logAuthSecurityEvent } from './auth-security-log';

const REVOKED_RETENTION_MS = 7 * 24 * 60 * 60 * 1000;

export type CreatedSession = {
  session: AuthSession;
  refreshToken: string;
  csrfToken: string;
};

@Injectable()
export class AuthSessionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly refreshTokens: RefreshTokenService,
    private readonly csrf: CsrfService,
  ) {}

  async createSession(input: {
    userId: string;
    clientApp: AuthClientApp;
    userAgent?: string | null;
    deviceLabel?: string | null;
  }): Promise<CreatedSession> {
    await this.pruneExpiredSessions();

    const refreshToken = this.refreshTokens.generate();
    const now = new Date();
    const expiresAt = new Date(now.getTime() + getEnvConfig().AUTH_SESSION_TTL_SECONDS * 1000);

    const session = await this.prisma.$transaction(async (tx) => {
      const created = await tx.authSession.create({
        data: {
          userId: input.userId,
          clientApp: input.clientApp,
          currentGeneration: 1,
          createdAt: now,
          expiresAt,
          lastUsedAt: now,
          userAgent: truncate(input.userAgent, 512),
          deviceLabel: truncate(input.deviceLabel, 120),
        },
      });

      await tx.refreshToken.create({
        data: {
          sessionId: created.id,
          tokenHash: this.refreshTokens.digest(refreshToken),
          generation: 1,
          createdAt: now,
          expiresAt,
        },
      });

      return created;
    });

    const csrfToken = this.csrf.issue({
      sessionId: session.id,
      clientApp: session.clientApp,
      generation: session.currentGeneration,
    });

    return { session, refreshToken, csrfToken };
  }

  /**
   * When a browser already holds this app's refresh cookie, revoke that session
   * before creating a new one (session fixation / account-switch safety).
   */
  async revokeByRefreshToken(
    refreshToken: string | undefined,
    clientApp: AuthClientApp,
    reason: SessionRevocationReason,
  ): Promise<void> {
    const hash = refreshToken ? this.refreshTokens.digestOrNull(refreshToken) : null;
    if (!hash) {
      return;
    }
    const token = await this.prisma.refreshToken.findUnique({
      where: { tokenHash: hash },
      include: { session: true },
    });
    if (!token || token.session.clientApp !== clientApp) {
      return;
    }
    await this.revokeSessionFamily(token.sessionId, reason);
  }

  async findActiveByRefreshToken(
    refreshToken: string,
    clientApp: AuthClientApp,
  ): Promise<AuthSession & { user: User }> {
    if (!this.refreshTokens.validateFormat(refreshToken)) {
      throw unauthorized(AUTH_ERROR_CODES.REFRESH_TOKEN_INVALID);
    }

    const hash = this.refreshTokens.digest(refreshToken);
    const token = await this.prisma.refreshToken.findUnique({
      where: { tokenHash: hash },
      include: { session: { include: { user: true } } },
    });

    if (!token || token.session.clientApp !== clientApp) {
      throw unauthorized(AUTH_ERROR_CODES.REFRESH_TOKEN_INVALID);
    }

    if (token.consumedAt || token.revokedAt) {
      throw unauthorized(AUTH_ERROR_CODES.REFRESH_TOKEN_INVALID);
    }

    this.assertSessionUsable(token.session);
    this.assertTokenNotExpired(token.expiresAt);

    if (!token.session.user.passwordHash) {
      throw unauthorized(AUTH_ERROR_CODES.UNAUTHORIZED);
    }

    return { ...token.session, user: token.session.user };
  }

  async assertActiveSession(sessionId: string, userId: string): Promise<AuthSession> {
    const session = await this.prisma.authSession.findUnique({ where: { id: sessionId } });
    if (!session || session.userId !== userId) {
      throw unauthorized(AUTH_ERROR_CODES.ACCESS_TOKEN_INVALID);
    }
    this.assertSessionUsable(session);
    return session;
  }

  issueCsrf(session: AuthSession): string {
    return this.csrf.issue({
      sessionId: session.id,
      clientApp: session.clientApp,
      generation: session.currentGeneration,
    });
  }

  async revokeSession(
    userId: string,
    sessionId: string,
    reason: SessionRevocationReason,
  ): Promise<void> {
    const session = await this.prisma.authSession.findUnique({ where: { id: sessionId } });
    if (!session || session.userId !== userId) {
      return;
    }
    await this.revokeSessionFamily(sessionId, reason);
  }

  async revokeAllForUser(userId: string, reason: SessionRevocationReason): Promise<number> {
    const sessions = await this.prisma.authSession.findMany({
      where: { userId, revokedAt: null },
      select: { id: true },
    });
    for (const session of sessions) {
      await this.revokeSessionFamily(session.id, reason);
    }
    return sessions.length;
  }

  async revokeSessionFamily(
    sessionId: string,
    reason: SessionRevocationReason,
  ): Promise<void> {
    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      await tx.authSession.updateMany({
        where: { id: sessionId, revokedAt: null },
        data: { revokedAt: now, revocationReason: reason },
      });
      await tx.refreshToken.updateMany({
        where: { sessionId, revokedAt: null },
        data: { revokedAt: now, revocationReason: reason },
      });
    });
    logAuthSecurityEvent('auth.session.revoked', { sessionId, reason });
  }

  async listForUser(userId: string, currentSessionId: string): Promise<AuthSessionView[]> {
    await this.pruneExpiredSessions();
    const sessions = await this.prisma.authSession.findMany({
      where: { userId },
      orderBy: { lastUsedAt: 'desc' },
      take: 50,
    });
    const now = Date.now();
    return sessions.map((session) => ({
      id: session.id,
      createdAt: session.createdAt.toISOString(),
      lastUsedAt: session.lastUsedAt.toISOString(),
      expiresAt: session.expiresAt.toISOString(),
      deviceLabel: session.deviceLabel,
      userAgent: session.userAgent,
      current: session.id === currentSessionId,
      status: resolveStatus(session, now),
    }));
  }

  assertSessionUsable(session: AuthSession): void {
    if (session.revokedAt) {
      throw unauthorized(AUTH_ERROR_CODES.SESSION_REVOKED);
    }
    if (session.expiresAt.getTime() <= Date.now()) {
      throw unauthorized(AUTH_ERROR_CODES.SESSION_EXPIRED);
    }
  }

  assertTokenNotExpired(expiresAt: Date): void {
    if (expiresAt.getTime() <= Date.now()) {
      throw unauthorized(AUTH_ERROR_CODES.REFRESH_TOKEN_EXPIRED);
    }
  }

  /** Opportunistic cleanup. Consumed tokens of active families are preserved. */
  async pruneExpiredSessions(): Promise<number> {
    const revokedBefore = new Date(Date.now() - REVOKED_RETENTION_MS);
    const result = await this.prisma.authSession.deleteMany({
      where: {
        OR: [{ expiresAt: { lt: new Date() } }, { revokedAt: { lt: revokedBefore } }],
      },
    });
    return result.count;
  }
}

function resolveStatus(session: AuthSession, now: number): AuthSessionStatus {
  if (session.revokedAt) {
    return 'revoked';
  }
  if (session.expiresAt.getTime() <= now) {
    return 'expired';
  }
  return 'active';
}

function truncate(value: string | null | undefined, max: number): string | null {
  if (!value) {
    return null;
  }
  return value.length > max ? value.slice(0, max) : value;
}

function unauthorized(code: string): UnauthorizedException {
  return new UnauthorizedException({
    statusCode: 401,
    code,
    message: 'Unauthorized',
  });
}

export { SESSION_REVOCATION_REASONS };

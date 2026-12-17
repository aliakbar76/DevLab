import { Injectable, UnauthorizedException } from '@nestjs/common';
import { AUTH_ERROR_CODES, type AuthSessionStatus, type AuthSessionView } from '@devlab/contracts';
import type { AuthSession, User } from '@devlab/database';
import { getEnvConfig } from '../config/env';
import { PrismaService } from '../prisma/prisma.service';
import { CsrfService } from './csrf.service';
import { RefreshTokenService } from './refresh-token.service';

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
    userAgent?: string | null;
    deviceLabel?: string | null;
  }): Promise<CreatedSession> {
    await this.pruneExpiredSessions();

    const refreshToken = this.refreshTokens.generate();
    const csrfToken = this.csrf.generate();
    const now = new Date();
    const expiresAt = new Date(now.getTime() + getEnvConfig().AUTH_SESSION_TTL_SECONDS * 1000);

    const session = await this.prisma.authSession.create({
      data: {
        userId: input.userId,
        refreshTokenHash: this.refreshTokens.digest(refreshToken),
        csrfTokenHash: this.csrf.digest(csrfToken),
        createdAt: now,
        expiresAt,
        lastUsedAt: now,
        userAgent: truncate(input.userAgent, 512),
        deviceLabel: truncate(input.deviceLabel, 120),
      },
    });

    return { session, refreshToken, csrfToken };
  }

  /**
   * When a browser already holds a refresh cookie, revoke that session before
   * creating a new one (session fixation / account-switch safety).
   */
  async revokeByRefreshToken(
    refreshToken: string | undefined,
    reason: string,
  ): Promise<void> {
    if (!refreshToken || !this.refreshTokens.validateFormat(refreshToken)) {
      return;
    }
    const hash = this.refreshTokens.digest(refreshToken);
    await this.prisma.authSession.updateMany({
      where: { refreshTokenHash: hash, revokedAt: null },
      data: { revokedAt: new Date(), revocationReason: reason },
    });
  }

  async findActiveByRefreshToken(refreshToken: string): Promise<AuthSession & { user: User }> {
    if (!this.refreshTokens.validateFormat(refreshToken)) {
      throw new UnauthorizedException({
        statusCode: 401,
        code: AUTH_ERROR_CODES.REFRESH_TOKEN_INVALID,
        message: 'Unauthorized',
      });
    }

    const hash = this.refreshTokens.digest(refreshToken);
    const session = await this.prisma.authSession.findUnique({
      where: { refreshTokenHash: hash },
      include: { user: true },
    });

    if (!session) {
      throw new UnauthorizedException({
        statusCode: 401,
        code: AUTH_ERROR_CODES.REFRESH_TOKEN_INVALID,
        message: 'Unauthorized',
      });
    }

    this.assertSessionUsable(session);

    if (!session.user.passwordHash) {
      throw new UnauthorizedException({
        statusCode: 401,
        code: AUTH_ERROR_CODES.UNAUTHORIZED,
        message: 'Unauthorized',
      });
    }

    return session;
  }

  async assertActiveSession(sessionId: string, userId: string): Promise<AuthSession> {
    const session = await this.prisma.authSession.findUnique({ where: { id: sessionId } });
    if (!session || session.userId !== userId) {
      throw new UnauthorizedException({
        statusCode: 401,
        code: AUTH_ERROR_CODES.ACCESS_TOKEN_INVALID,
        message: 'Unauthorized',
      });
    }
    this.assertSessionUsable(session);
    return session;
  }

  async touch(sessionId: string): Promise<void> {
    await this.prisma.authSession.update({
      where: { id: sessionId },
      data: { lastUsedAt: new Date() },
    });
  }

  async rotateCsrf(sessionId: string): Promise<string> {
    const csrfToken = this.csrf.generate();
    await this.prisma.authSession.update({
      where: { id: sessionId },
      data: { csrfTokenHash: this.csrf.digest(csrfToken) },
    });
    return csrfToken;
  }

  async revokeSession(
    userId: string,
    sessionId: string,
    reason: string,
  ): Promise<void> {
    await this.prisma.authSession.updateMany({
      where: { id: sessionId, userId, revokedAt: null },
      data: { revokedAt: new Date(), revocationReason: reason },
    });
  }

  async revokeAllForUser(userId: string, reason: string): Promise<number> {
    const result = await this.prisma.authSession.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date(), revocationReason: reason },
    });
    return result.count;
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
      throw new UnauthorizedException({
        statusCode: 401,
        code: AUTH_ERROR_CODES.SESSION_REVOKED,
        message: 'Unauthorized',
      });
    }
    if (session.expiresAt.getTime() <= Date.now()) {
      throw new UnauthorizedException({
        statusCode: 401,
        code: AUTH_ERROR_CODES.SESSION_EXPIRED,
        message: 'Unauthorized',
      });
    }
  }

  /** Opportunistic cleanup — no background worker required. */
  async pruneExpiredSessions(): Promise<number> {
    const revokedBefore = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const result = await this.prisma.authSession.deleteMany({
      where: {
        OR: [
          { expiresAt: { lt: new Date() } },
          { revokedAt: { lt: revokedBefore } },
        ],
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

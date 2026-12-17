import {
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import {
  AUTH_ERROR_CODES,
  CSRF_HEADER,
  classifyLoginIdentifier,
  type AuthSessionsResponse,
  type CsrfBootstrapResponse,
  type LoginRequest,
  type LoginResponse,
  type RegisterRequest,
  type RegisterResponse,
} from '@devlab/contracts';
import { Prisma } from '@devlab/database';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { PrismaService } from '../prisma/prisma.service';
import { AccessTokenService } from './access-token.service';
import { AuthSessionService } from './auth-session.service';
import { CsrfService } from './csrf.service';
import { PasswordHashService } from './password-hash.service';
import { RateLimitService } from './rate-limit.service';
import {
  REFRESH_COOKIE_NAME,
  getClearRefreshCookieOptions,
  getRefreshCookieOptions,
} from './refresh-cookie';
import { toAuthenticatedUser } from './user-mapper';

type CookieRequest = FastifyRequest & {
  cookies?: Record<string, string | undefined>;
};

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordHashService,
    private readonly tokens: AccessTokenService,
    private readonly rateLimit: RateLimitService,
    private readonly sessions: AuthSessionService,
    private readonly csrf: CsrfService,
  ) {}

  async login(
    input: LoginRequest,
    request: CookieRequest,
    reply: FastifyReply,
  ): Promise<LoginResponse> {
    this.csrf.assertLoginRequestContract(request.headers);
    const classified = classifyLoginIdentifier(input.identifier);
    this.rateLimit.assertLoginAllowed(classified.normalized);

    const user =
      classified.kind === 'email'
        ? await this.prisma.user.findUnique({
            where: { emailNormalized: classified.normalized },
          })
        : await this.prisma.user.findUnique({
            where: { usernameNormalized: classified.normalized },
          });

    const valid = await this.passwords.verifyOrDummy(user?.passwordHash, input.password);
    if (!user || !valid) {
      throw new UnauthorizedException({
        statusCode: 401,
        code: AUTH_ERROR_CODES.INVALID_CREDENTIALS,
        message: 'Invalid credentials',
      });
    }

    const existingRefresh = request.cookies?.[REFRESH_COOKIE_NAME];
    await this.sessions.revokeByRefreshToken(existingRefresh, 'replaced_on_login');

    const { session, refreshToken, csrfToken } = await this.sessions.createSession({
      userId: user.id,
      userAgent: headerValue(request.headers, 'user-agent'),
      deviceLabel: null,
    });

    const { accessToken, expiresIn } = await this.tokens.sign({
      userId: user.id,
      sessionId: session.id,
    });

    this.setRefreshCookie(reply, refreshToken, session.expiresAt);
    this.setNoStore(reply);

    return {
      accessToken,
      tokenType: 'Bearer',
      expiresIn,
      csrfToken,
      user: toAuthenticatedUser(user),
    };
  }

  async refresh(request: CookieRequest, reply: FastifyReply): Promise<LoginResponse> {
    this.csrf.assertTrustedOrigin(request.headers);
    this.rateLimit.assertRefreshAllowed(clientKey(request));

    const refreshToken = request.cookies?.[REFRESH_COOKIE_NAME];
    if (!refreshToken) {
      throw new UnauthorizedException({
        statusCode: 401,
        code: AUTH_ERROR_CODES.REFRESH_TOKEN_MISSING,
        message: 'Unauthorized',
      });
    }

    const session = await this.sessions.findActiveByRefreshToken(refreshToken);
    this.csrf.verify(headerValue(request.headers, CSRF_HEADER), session.csrfTokenHash);

    await this.sessions.touch(session.id);
    const csrfToken = await this.sessions.rotateCsrf(session.id);

    const { accessToken, expiresIn } = await this.tokens.sign({
      userId: session.userId,
      sessionId: session.id,
    });

    // Absolute lifetime unchanged — re-set cookie with original expiresAt.
    this.setRefreshCookie(reply, refreshToken, session.expiresAt);
    this.setNoStore(reply);

    return {
      accessToken,
      tokenType: 'Bearer',
      expiresIn,
      csrfToken,
      user: toAuthenticatedUser(session.user),
    };
  }

  async bootstrapCsrf(
    request: CookieRequest,
    reply: FastifyReply,
  ): Promise<CsrfBootstrapResponse> {
    this.csrf.assertTrustedOrigin(request.headers);
    this.setNoStore(reply);

    const refreshToken = request.cookies?.[REFRESH_COOKIE_NAME];
    if (!refreshToken) {
      return { csrfToken: null, authenticated: false };
    }

    try {
      const session = await this.sessions.findActiveByRefreshToken(refreshToken);
      const csrfToken = await this.sessions.rotateCsrf(session.id);
      return { csrfToken, authenticated: true };
    } catch {
      this.clearRefreshCookie(reply);
      return { csrfToken: null, authenticated: false };
    }
  }

  async logout(
    userId: string,
    sessionId: string,
    request: CookieRequest,
    reply: FastifyReply,
  ): Promise<void> {
    this.csrf.assertTrustedOrigin(request.headers);

    const refreshToken = request.cookies?.[REFRESH_COOKIE_NAME];
    if (refreshToken) {
      try {
        const session = await this.sessions.findActiveByRefreshToken(refreshToken);
        this.csrf.verify(headerValue(request.headers, CSRF_HEADER), session.csrfTokenHash);
      } catch {
        // Still revoke the access-token session and clear cookie.
      }
    }

    await this.sessions.revokeSession(userId, sessionId, 'logout');
    this.clearRefreshCookie(reply);
    this.setNoStore(reply);
  }

  async listSessions(userId: string, sessionId: string): Promise<AuthSessionsResponse> {
    const sessions = await this.sessions.listForUser(userId, sessionId);
    return { sessions };
  }

  async revokeSession(
    userId: string,
    currentSessionId: string,
    targetSessionId: string,
    request: CookieRequest,
    reply: FastifyReply,
  ): Promise<void> {
    this.csrf.assertTrustedOrigin(request.headers);
    const refreshToken = request.cookies?.[REFRESH_COOKIE_NAME];
    if (refreshToken) {
      const session = await this.sessions.findActiveByRefreshToken(refreshToken);
      this.csrf.verify(headerValue(request.headers, CSRF_HEADER), session.csrfTokenHash);
    } else {
      throw new UnauthorizedException({
        statusCode: 401,
        code: AUTH_ERROR_CODES.CSRF_VALIDATION_FAILED,
        message: 'Unauthorized',
      });
    }

    await this.sessions.revokeSession(userId, targetSessionId, 'user_revoke');
    if (targetSessionId === currentSessionId) {
      this.clearRefreshCookie(reply);
    }
    this.setNoStore(reply);
  }

  async revokeAllSessions(
    userId: string,
    request: CookieRequest,
    reply: FastifyReply,
  ): Promise<void> {
    this.csrf.assertTrustedOrigin(request.headers);
    const refreshToken = request.cookies?.[REFRESH_COOKIE_NAME];
    if (refreshToken) {
      const session = await this.sessions.findActiveByRefreshToken(refreshToken);
      this.csrf.verify(headerValue(request.headers, CSRF_HEADER), session.csrfTokenHash);
    } else {
      throw new UnauthorizedException({
        statusCode: 401,
        code: AUTH_ERROR_CODES.CSRF_VALIDATION_FAILED,
        message: 'Unauthorized',
      });
    }

    await this.sessions.revokeAllForUser(userId, 'user_revoke_all');
    this.clearRefreshCookie(reply);
    this.setNoStore(reply);
  }

  async register(input: RegisterRequest): Promise<RegisterResponse> {
    this.rateLimit.assertRegisterAllowed(input.email);

    const passwordHash = await this.passwords.hash(input.password);

    try {
      const user = await this.prisma.user.create({
        data: {
          name: input.name,
          username: input.username,
          usernameNormalized: input.username,
          email: input.email,
          emailNormalized: input.email,
          mobile: input.mobile,
          mobileNormalized: input.mobile,
          passwordHash,
          isAdmin: false,
        },
      });

      return { user: toAuthenticatedUser(user) };
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException({
          statusCode: 409,
          code: AUTH_ERROR_CODES.CONFLICT,
          message: 'An account with these details already exists',
        });
      }
      throw error;
    }
  }

  async getCurrentUser(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || !user.passwordHash) {
      throw new UnauthorizedException({
        statusCode: 401,
        code: AUTH_ERROR_CODES.UNAUTHORIZED,
        message: 'Unauthorized',
      });
    }
    return toAuthenticatedUser(user);
  }

  private setRefreshCookie(reply: FastifyReply, token: string, expiresAt: Date): void {
    reply.setCookie(REFRESH_COOKIE_NAME, token, getRefreshCookieOptions(expiresAt));
  }

  private clearRefreshCookie(reply: FastifyReply): void {
    reply.clearCookie(REFRESH_COOKIE_NAME, getClearRefreshCookieOptions());
  }

  private setNoStore(reply: FastifyReply): void {
    void reply.header('Cache-Control', 'no-store');
  }
}

function headerValue(
  headers: Record<string, string | string[] | undefined>,
  name: string,
): string | undefined {
  const lower = name.toLowerCase();
  const raw = headers[name] ?? headers[lower];
  if (Array.isArray(raw)) {
    return raw[0];
  }
  return raw;
}

function clientKey(request: CookieRequest): string {
  const forwarded = headerValue(request.headers, 'x-forwarded-for');
  if (forwarded) {
    return forwarded.split(',')[0]?.trim() || 'unknown';
  }
  return request.ip || 'unknown';
}

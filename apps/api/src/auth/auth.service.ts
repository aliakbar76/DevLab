import {
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import {
  AUTH_ERROR_CODES,
  CSRF_HEADER,
  SESSION_REVOCATION_REASONS,
  classifyLoginIdentifier,
  type AuthClientApp,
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
import { RateLimitIdentityResolver } from '../rate-limit/rate-limit-identity.resolver';
import { RateLimitService } from '../rate-limit/rate-limit.service';
import { AccessTokenService } from './access-token.service';
import { headerValue, resolveClientApp } from './auth-origin';
import { logAuthSecurityEvent } from './auth-security-log';
import { AuthSessionService } from './auth-session.service';
import { CsrfService } from './csrf.service';
import { PasswordHashService } from './password-hash.service';
import {
  getClearRefreshCookieOptions,
  getRefreshCookieName,
  getRefreshCookieOptions,
} from './refresh-cookie';
import { RefreshRotationService } from './refresh-rotation.service';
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
    private readonly rateLimitIdentity: RateLimitIdentityResolver,
    private readonly sessions: AuthSessionService,
    private readonly csrf: CsrfService,
    private readonly rotation: RefreshRotationService,
  ) {}

  async login(
    input: LoginRequest,
    request: CookieRequest,
    reply: FastifyReply,
  ): Promise<LoginResponse> {
    this.csrf.assertLoginRequestContract(request.headers);
    const clientApp = resolveClientApp(request.headers);
    const classified = classifyLoginIdentifier(input.identifier);
    await this.rateLimit.enforce(
      [
        {
          policy: 'auth.login.identifier',
          identity: this.rateLimitIdentity.loginIdentifier(input.identifier),
        },
      ],
      request.id,
    );

    const user =
      classified.kind === 'email'
        ? await this.prisma.user.findUnique({
            where: { emailNormalized: classified.normalized },
          })
        : await this.prisma.user.findUnique({
            where: { usernameNormalized: classified.normalized },
          });

    await this.rateLimit.enforce(
      [
        {
          policy: 'auth.login.account',
          identity: this.rateLimitIdentity.loginAccount(user?.id, input.identifier),
        },
      ],
      request.id,
    );

    const valid = await this.passwords.verifyOrDummy(user?.passwordHash, input.password);
    if (!user || !valid) {
      throw new UnauthorizedException({
        statusCode: 401,
        code: AUTH_ERROR_CODES.INVALID_CREDENTIALS,
        message: 'Invalid credentials',
      });
    }

    const cookieName = getRefreshCookieName(clientApp);
    await this.sessions.revokeByRefreshToken(
      request.cookies?.[cookieName],
      clientApp,
      SESSION_REVOCATION_REASONS.REPLACED_ON_LOGIN,
    );

    const { session, refreshToken, csrfToken } = await this.sessions.createSession({
      userId: user.id,
      clientApp,
      userAgent: headerValue(request.headers, 'user-agent'),
      deviceLabel: null,
    });

    const { accessToken, expiresIn } = await this.tokens.sign({
      userId: user.id,
      sessionId: session.id,
    });

    this.setRefreshCookie(reply, clientApp, refreshToken, session.expiresAt);
    this.setNoStore(reply);
    logAuthSecurityEvent('auth.login.succeeded', {
      userId: user.id,
      sessionId: session.id,
      clientApp,
    });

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
    const clientApp = resolveClientApp(request.headers);

    const refreshToken = request.cookies?.[getRefreshCookieName(clientApp)];
    if (!refreshToken) {
      throw new UnauthorizedException({
        statusCode: 401,
        code: AUTH_ERROR_CODES.REFRESH_TOKEN_MISSING,
        message: 'Unauthorized',
      });
    }

    const rotated = await this.rotation.rotate({
      refreshToken,
      csrfToken: headerValue(request.headers, CSRF_HEADER),
      clientApp,
      requestId: request.id,
    });

    const { accessToken, expiresIn } = await this.tokens.sign({
      userId: rotated.session.userId,
      sessionId: rotated.session.id,
    });

    this.setRefreshCookie(reply, clientApp, rotated.refreshToken, rotated.session.expiresAt);
    this.setNoStore(reply);

    return {
      accessToken,
      tokenType: 'Bearer',
      expiresIn,
      csrfToken: rotated.csrfToken,
      user: toAuthenticatedUser(rotated.user),
    };
  }

  async bootstrapCsrf(
    request: CookieRequest,
    reply: FastifyReply,
  ): Promise<CsrfBootstrapResponse> {
    this.csrf.assertTrustedOrigin(request.headers);
    this.setNoStore(reply);
    const clientApp = resolveClientApp(request.headers);

    const refreshToken = request.cookies?.[getRefreshCookieName(clientApp)];
    if (!refreshToken) {
      return { csrfToken: null, authenticated: false };
    }

    try {
      const session = await this.sessions.findActiveByRefreshToken(refreshToken, clientApp);
      return { csrfToken: this.sessions.issueCsrf(session), authenticated: true };
    } catch {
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
    const clientApp = resolveClientApp(request.headers);
    await this.assertCurrentSessionCsrf(sessionId, userId, clientApp, request);

    await this.sessions.revokeSession(userId, sessionId, SESSION_REVOCATION_REASONS.LOGOUT);
    this.clearRefreshCookie(reply, clientApp);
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
    const clientApp = resolveClientApp(request.headers);
    await this.assertCurrentSessionCsrf(currentSessionId, userId, clientApp, request);

    await this.sessions.revokeSession(
      userId,
      targetSessionId,
      SESSION_REVOCATION_REASONS.USER_REQUEST,
    );
    if (targetSessionId === currentSessionId) {
      this.clearRefreshCookie(reply, clientApp);
    }
    this.setNoStore(reply);
  }

  async revokeAllSessions(
    userId: string,
    currentSessionId: string,
    request: CookieRequest,
    reply: FastifyReply,
  ): Promise<void> {
    this.csrf.assertTrustedOrigin(request.headers);
    const clientApp = resolveClientApp(request.headers);
    await this.assertCurrentSessionCsrf(currentSessionId, userId, clientApp, request);

    await this.sessions.revokeAllForUser(userId, SESSION_REVOCATION_REASONS.ALL_SESSIONS_REVOKED);
    this.clearRefreshCookie(reply, clientApp);
    this.setNoStore(reply);
  }

  async register(input: RegisterRequest, request: CookieRequest): Promise<RegisterResponse> {
    this.csrf.assertLoginRequestContract(request.headers);
    await this.rateLimit.enforce(
      this.rateLimitIdentity.registerIdentifiers(input).map((identity) => ({
        policy: 'auth.register.identifier' as const,
        identity,
      })),
      request.id,
    );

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

  private async assertCurrentSessionCsrf(
    sessionId: string,
    userId: string,
    clientApp: AuthClientApp,
    request: CookieRequest,
  ): Promise<void> {
    const session = await this.sessions.assertActiveSession(sessionId, userId);
    if (session.clientApp !== clientApp) {
      throw new UnauthorizedException({
        statusCode: 401,
        code: AUTH_ERROR_CODES.CSRF_VALIDATION_FAILED,
        message: 'Unauthorized',
      });
    }
    this.csrf.verify(headerValue(request.headers, CSRF_HEADER), {
      sessionId: session.id,
      clientApp: session.clientApp,
      generation: session.currentGeneration,
    });
  }

  private setRefreshCookie(
    reply: FastifyReply,
    clientApp: AuthClientApp,
    token: string,
    expiresAt: Date,
  ): void {
    reply.setCookie(getRefreshCookieName(clientApp), token, getRefreshCookieOptions(expiresAt));
  }

  private clearRefreshCookie(reply: FastifyReply, clientApp: AuthClientApp): void {
    reply.clearCookie(getRefreshCookieName(clientApp), getClearRefreshCookieOptions());
  }

  private setNoStore(reply: FastifyReply): void {
    void reply.header('Cache-Control', 'no-store');
  }
}

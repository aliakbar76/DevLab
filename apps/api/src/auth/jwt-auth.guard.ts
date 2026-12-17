import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AUTH_ERROR_CODES } from '@devlab/contracts';
import type { CurrentUser } from '../identity/identity.types';
import { PrismaService } from '../prisma/prisma.service';
import { AccessTokenService } from './access-token.service';
import { AuthSessionService } from './auth-session.service';
import { IS_PUBLIC_KEY } from './public.decorator';
import { toAuthenticatedUser } from './user-mapper';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly tokens: AccessTokenService,
    private readonly sessions: AuthSessionService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest<{
      headers: Record<string, string | string[] | undefined>;
      user?: CurrentUser;
    }>();

    const token = this.extractBearerToken(request.headers);
    if (!token) {
      throw new UnauthorizedException({
        statusCode: 401,
        code: AUTH_ERROR_CODES.ACCESS_TOKEN_MISSING,
        message: 'Unauthorized',
      });
    }

    const claims = await this.tokens.verify(token);
    await this.sessions.assertActiveSession(claims.sid, claims.sub);

    const user = await this.prisma.user.findUnique({ where: { id: claims.sub } });
    if (!user || !user.passwordHash) {
      throw new UnauthorizedException({
        statusCode: 401,
        code: AUTH_ERROR_CODES.UNAUTHORIZED,
        message: 'Unauthorized',
      });
    }

    const authenticated = toAuthenticatedUser(user);
    request.user = {
      ...authenticated,
      sessionId: claims.sid,
    };
    return true;
  }

  private extractBearerToken(
    headers: Record<string, string | string[] | undefined>,
  ): string | null {
    const raw = headers.authorization ?? headers.Authorization;
    const value = Array.isArray(raw) ? raw[0] : raw;
    if (!value) {
      return null;
    }
    const [scheme, token] = value.split(' ');
    if (scheme?.toLowerCase() !== 'bearer' || !token) {
      return null;
    }
    return token;
  }
}

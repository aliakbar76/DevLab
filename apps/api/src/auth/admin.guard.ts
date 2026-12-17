import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AUTH_ERROR_CODES } from '@devlab/contracts';
import type { CurrentUser } from '../identity/identity.types';
import { IS_ADMIN_KEY } from './admin.decorator';

@Injectable()
export class AdminGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiresAdmin = this.reflector.getAllAndOverride<boolean>(IS_ADMIN_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!requiresAdmin) {
      return true;
    }

    const request = context.switchToHttp().getRequest<{ user?: CurrentUser }>();
    if (!request.user?.isAdmin) {
      throw new ForbiddenException({
        statusCode: 403,
        code: AUTH_ERROR_CODES.FORBIDDEN,
        message: 'Admin access required',
      });
    }
    return true;
  }
}

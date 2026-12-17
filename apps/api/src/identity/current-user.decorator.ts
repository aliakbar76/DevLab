import { createParamDecorator, type ExecutionContext, UnauthorizedException } from '@nestjs/common';
import type { CurrentUser } from './identity.types';

export const CurrentAuthUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): CurrentUser => {
    const request = ctx.switchToHttp().getRequest<{ user?: CurrentUser }>();
    if (!request.user) {
      throw new UnauthorizedException({
        code: 'UNAUTHORIZED',
        message: 'Unauthorized',
      });
    }
    return request.user;
  },
);

/** @deprecated Use CurrentAuthUser — kept temporarily during rename. */
export const CurrentDemoUser = CurrentAuthUser;

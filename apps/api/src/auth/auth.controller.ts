import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  loginRequestSchema,
  registerRequestSchema,
} from '@devlab/contracts';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { createZodDto } from 'nestjs-zod';
import { CurrentAuthUser } from '../identity/current-user.decorator';
import type { CurrentUser } from '../identity/identity.types';
import {
  ApiAuthenticatedErrors,
  ApiConflictError,
  ApiCreatedJson,
  ApiEmptySuccess,
  ApiInternalError,
  ApiOkJson,
  ApiPayloadTooLargeError,
  ApiPublicWriteErrors,
  ApiUnauthorizedError,
  ApiUnsupportedMediaTypeError,
} from '../openapi/api-responses';
import { RateLimit } from '../rate-limit/rate-limit.decorators';
import { AuthService } from './auth.service';
import { Public } from './public.decorator';

class LoginRequestDto extends createZodDto(loginRequestSchema) {}
class RegisterRequestDto extends createZodDto(registerRequestSchema) {}

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @RateLimit('auth.login.ip')
  @Post('login')
  @HttpCode(200)
  @ApiOkJson('Authenticated session with a short-lived access token')
  @ApiPublicWriteErrors()
  login(
    @Body() body: LoginRequestDto,
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    return this.authService.login(body, request, reply);
  }

  @Public()
  @RateLimit('auth.register.ip')
  @Post('register')
  @ApiCreatedJson('User created. No session is issued.')
  @ApiPublicWriteErrors()
  @ApiConflictError()
  register(
    @Body() body: RegisterRequestDto,
    @Req() request: FastifyRequest,
  ) {
    return this.authService.register(body, request);
  }

  @Public()
  @RateLimit('auth.refresh.ip')
  @Post('refresh')
  @HttpCode(200)
  @ApiOkJson('Rotated access token and CSRF token')
  @ApiUnauthorizedError()
  @ApiPayloadTooLargeError()
  @ApiUnsupportedMediaTypeError()
  @ApiInternalError()
  refresh(
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    return this.authService.refresh(request, reply);
  }

  @Public()
  @RateLimit('auth.csrf.ip')
  @Get('csrf')
  @ApiOkJson('CSRF bootstrap token. Unauthenticated callers receive csrfToken null.')
  @ApiUnauthorizedError()
  @ApiInternalError()
  csrf(
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    return this.authService.bootstrapCsrf(request, reply);
  }

  @ApiBearerAuth('bearer')
  @RateLimit('auth.logout.user')
  @Post('logout')
  @HttpCode(204)
  @ApiEmptySuccess('Current session revoked')
  @ApiAuthenticatedErrors()
  async logout(
    @CurrentAuthUser() user: CurrentUser,
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    await this.authService.logout(user.id, user.sessionId, request, reply);
  }

  @ApiBearerAuth('bearer')
  @Get('me')
  @ApiOkJson('Current authenticated user')
  @ApiAuthenticatedErrors()
  me(@CurrentAuthUser() user: CurrentUser) {
    return this.authService.getCurrentUser(user.id);
  }

  @ApiBearerAuth('bearer')
  @Get('sessions')
  @ApiOkJson('Sessions that belong to the current user')
  @ApiAuthenticatedErrors()
  sessions(@CurrentAuthUser() user: CurrentUser) {
    return this.authService.listSessions(user.id, user.sessionId);
  }

  @ApiBearerAuth('bearer')
  @RateLimit('auth.session-revocation.user')
  @Delete('sessions/:sessionId')
  @HttpCode(204)
  @ApiEmptySuccess('Session revoked, or a silent no-op when the id is unknown')
  @ApiAuthenticatedErrors()
  async revokeSession(
    @CurrentAuthUser() user: CurrentUser,
    @Param('sessionId') sessionId: string,
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    await this.authService.revokeSession(
      user.id,
      user.sessionId,
      sessionId,
      request,
      reply,
    );
  }

  @ApiBearerAuth('bearer')
  @RateLimit('auth.session-revocation.user')
  @Delete('sessions')
  @HttpCode(204)
  @ApiEmptySuccess('All sessions for the current user revoked')
  @ApiAuthenticatedErrors()
  async revokeAllSessions(
    @CurrentAuthUser() user: CurrentUser,
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    await this.authService.revokeAllSessions(user.id, user.sessionId, request, reply);
  }
}

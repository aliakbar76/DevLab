import {
  Controller,
  Get,
  Patch,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { profileAvailabilityQuerySchema } from '@devlab/contracts';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { CurrentAuthUser } from '../identity/current-user.decorator';
import type { CurrentUser } from '../identity/identity.types';
import {
  ApiAuthenticatedErrors,
  ApiBadRequestError,
  ApiConflictError,
  ApiCreatedJson,
  ApiJsonWriteErrors,
  ApiMemberReadErrors,
  ApiNotFoundError,
  ApiOkJson,
} from '../openapi/api-responses';
import { RateLimit } from '../rate-limit/rate-limit.decorators';
import { validationException, zodFieldErrors } from './profile-errors';
import { coerceJsonPayload, parseProfileHttpRequest } from './profile-request';
import { ProfileService } from './profile.service';

@ApiTags('profile')
@ApiBearerAuth('bearer')
@Controller('profile')
export class ProfileController {
  constructor(private readonly profiles: ProfileService) {}

  @Get()
  @ApiOkJson('Current user profile, or profile: null when incomplete')
  @ApiAuthenticatedErrors()
  getCurrent(@CurrentAuthUser() user: CurrentUser) {
    return this.profiles.getCurrent(user.id);
  }

  @Get('availability')
  @RateLimit('profile.availability.user')
  @ApiOkJson('Advisory uniqueness check after local format validation')
  @ApiAuthenticatedErrors()
  @ApiBadRequestError()
  availability(@CurrentAuthUser() user: CurrentUser, @Query() query: Record<string, unknown>) {
    const parsed = profileAvailabilityQuerySchema.safeParse(query);
    if (!parsed.success) {
      throw validationException(zodFieldErrors(parsed.error));
    }
    return this.profiles.availability(user.id, parsed.data.field, parsed.data.value);
  }

  @Get('files/image')
  @ApiOkJson('Owned profile image bytes')
  @ApiMemberReadErrors()
  async image(
    @CurrentAuthUser() user: CurrentUser,
    @Res({ passthrough: false }) reply: FastifyReply,
  ) {
    return this.sendFile(user.id, 'image', reply);
  }

  @Get('files/resume')
  @ApiOkJson('Owned resume file bytes')
  @ApiMemberReadErrors()
  async resume(
    @CurrentAuthUser() user: CurrentUser,
    @Res({ passthrough: false }) reply: FastifyReply,
  ) {
    return this.sendFile(user.id, 'resume', reply);
  }

  @Post()
  @RateLimit('profile.write.user')
  @ApiConsumes('application/json', 'multipart/form-data')
  @ApiCreatedJson('Profile completed for the current user')
  @ApiJsonWriteErrors()
  @ApiConflictError()
  async complete(@CurrentAuthUser() user: CurrentUser, @Req() request: FastifyRequest) {
    const parsed = await parseProfileHttpRequest(request);
    return this.profiles.complete(user.id, {
      payload: coerceJsonPayload(parsed.payload),
      files: parsed.files,
    });
  }

  @Patch()
  @RateLimit('profile.write.user')
  @ApiConsumes('application/json', 'multipart/form-data')
  @ApiOkJson('Updated profile')
  @ApiJsonWriteErrors()
  @ApiNotFoundError()
  @ApiConflictError()
  async update(@CurrentAuthUser() user: CurrentUser, @Req() request: FastifyRequest) {
    const parsed = await parseProfileHttpRequest(request);
    return this.profiles.update(user.id, {
      payload: coerceJsonPayload(parsed.payload),
      files: parsed.files,
    });
  }

  private async sendFile(userId: string, kind: 'image' | 'resume', reply: FastifyReply) {
    const file = await this.profiles.readOwnedFile(userId, kind);
    const safeName = file.filename.replace(/["\r\n]/g, '_');
    void reply.header('Content-Type', file.mimeType);
    void reply.header('X-Content-Type-Options', 'nosniff');
    void reply.header('Cache-Control', 'private, no-store');
    void reply.header(
      'Content-Disposition',
      `${file.disposition}; filename="${safeName}"`,
    );
    return reply.send(file.bytes);
  }
}

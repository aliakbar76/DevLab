import { Body, Controller, Delete, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { createProjectSchema, updateProjectSchema } from '@devlab/contracts';
import { createZodDto } from 'nestjs-zod';
import { CurrentAuthUser } from '../identity/current-user.decorator';
import type { CurrentUser } from '../identity/identity.types';
import {
  ApiAuthenticatedErrors,
  ApiCreatedJson,
  ApiJsonWriteErrors,
  ApiMemberReadErrors,
  ApiNotFoundError,
  ApiOkJson,
} from '../openapi/api-responses';
import { ProjectsService } from './projects.service';

class CreateProjectDto extends createZodDto(createProjectSchema) {}
class UpdateProjectDto extends createZodDto(updateProjectSchema) {}

@ApiTags('projects')
@ApiBearerAuth('bearer')
@Controller('projects')
export class ProjectsController {
  constructor(private readonly projectsService: ProjectsService) {}

  @Get()
  @ApiOkJson('Projects the caller belongs to')
  @ApiAuthenticatedErrors()
  list(@CurrentAuthUser() user: CurrentUser) {
    return this.projectsService.listForUser(user.id);
  }

  @Get(':id')
  @ApiOkJson('Project details for a member')
  @ApiMemberReadErrors()
  getById(@CurrentAuthUser() user: CurrentUser, @Param('id') id: string) {
    return this.projectsService.getByIdForUser(user.id, id);
  }

  @Get(':id/members')
  @ApiOkJson('Members of a project the caller belongs to')
  @ApiMemberReadErrors()
  listMembers(@CurrentAuthUser() user: CurrentUser, @Param('id') id: string) {
    return this.projectsService.listMembers(user.id, id);
  }

  @Post()
  @ApiCreatedJson('Project created with the caller as a member')
  @ApiJsonWriteErrors()
  create(@CurrentAuthUser() user: CurrentUser, @Body() body: CreateProjectDto) {
    return this.projectsService.create(user.id, body);
  }

  @Patch(':id')
  @ApiOkJson('Updated project')
  @ApiJsonWriteErrors()
  @ApiNotFoundError()
  update(
    @CurrentAuthUser() user: CurrentUser,
    @Param('id') id: string,
    @Body() body: UpdateProjectDto,
  ) {
    return this.projectsService.update(user.id, id, body);
  }

  @Delete(':id')
  @ApiOkJson('Project deleted. Body is { id, deleted: true }.')
  @ApiMemberReadErrors()
  remove(@CurrentAuthUser() user: CurrentUser, @Param('id') id: string) {
    return this.projectsService.remove(user.id, id);
  }
}

import { Body, Controller, Delete, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { createProjectSchema, updateProjectSchema } from '@devlab/contracts';
import { createZodDto } from 'nestjs-zod';
import { CurrentAuthUser } from '../identity/current-user.decorator';
import type { CurrentUser } from '../identity/identity.types';
import { ProjectsService } from './projects.service';

class CreateProjectDto extends createZodDto(createProjectSchema) {}
class UpdateProjectDto extends createZodDto(updateProjectSchema) {}

@ApiTags('projects')
@ApiBearerAuth('bearer')
@Controller('projects')
export class ProjectsController {
  constructor(private readonly projectsService: ProjectsService) {}

  @Get()
  list(@CurrentAuthUser() user: CurrentUser) {
    return this.projectsService.listForUser(user.id);
  }

  @Get(':id')
  getById(@CurrentAuthUser() user: CurrentUser, @Param('id') id: string) {
    return this.projectsService.getByIdForUser(user.id, id);
  }

  @Get(':id/members')
  listMembers(@CurrentAuthUser() user: CurrentUser, @Param('id') id: string) {
    return this.projectsService.listMembers(user.id, id);
  }

  @Post()
  create(@CurrentAuthUser() user: CurrentUser, @Body() body: CreateProjectDto) {
    return this.projectsService.create(user.id, body);
  }

  @Patch(':id')
  update(
    @CurrentAuthUser() user: CurrentUser,
    @Param('id') id: string,
    @Body() body: UpdateProjectDto,
  ) {
    return this.projectsService.update(user.id, id, body);
  }

  @Delete(':id')
  remove(@CurrentAuthUser() user: CurrentUser, @Param('id') id: string) {
    return this.projectsService.remove(user.id, id);
  }
}

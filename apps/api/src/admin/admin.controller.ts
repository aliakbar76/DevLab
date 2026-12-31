import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AdminOnly } from '../auth/admin.decorator';
import { ApiAdminErrors, ApiOkJson } from '../openapi/api-responses';
import { AdminService } from './admin.service';

@ApiTags('admin')
@ApiBearerAuth('bearer')
@AdminOnly()
@Controller('admin')
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Get('stats')
  @ApiOkJson('Admin aggregate statistics')
  @ApiAdminErrors()
  getStats() {
    return this.adminService.getStats();
  }

  @Get('projects')
  @ApiOkJson('All projects, admin only')
  @ApiAdminErrors()
  listProjects() {
    return this.adminService.listAllProjects();
  }

  @Get('tasks')
  @ApiOkJson('All tasks, admin only')
  @ApiAdminErrors()
  listTasks() {
    return this.adminService.listAllTasks();
  }
}

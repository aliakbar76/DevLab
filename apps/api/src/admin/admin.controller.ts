import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AdminOnly } from '../auth/admin.decorator';
import { AdminService } from './admin.service';

@ApiTags('admin')
@ApiBearerAuth('bearer')
@AdminOnly()
@Controller('admin')
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Get('stats')
  getStats() {
    return this.adminService.getStats();
  }

  @Get('projects')
  listProjects() {
    return this.adminService.listAllProjects();
  }

  @Get('tasks')
  listTasks() {
    return this.adminService.listAllTasks();
  }
}

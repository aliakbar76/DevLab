import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentAuthUser } from '../identity/current-user.decorator';
import type { CurrentUser } from '../identity/identity.types';
import { DashboardService } from './dashboard.service';

@ApiTags('dashboard')
@ApiBearerAuth('bearer')
@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  @Get()
  get(@CurrentAuthUser() user: CurrentUser) {
    return this.dashboardService.getForUser(user.id);
  }
}

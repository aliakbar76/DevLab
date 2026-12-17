import { Controller, Get, UseGuards } from '@nestjs/common';
import { ApiSecurity, ApiTags } from '@nestjs/swagger';
import { CurrentDemoUser } from '../identity/current-user.decorator';
import { DemoIdentityGuard } from '../identity/demo-identity.guard';
import type { CurrentUser } from '../identity/identity.types';
import { DashboardService } from './dashboard.service';

@ApiTags('dashboard')
@ApiSecurity('demo-user')
@UseGuards(DemoIdentityGuard)
@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  @Get()
  get(@CurrentDemoUser() user: CurrentUser) {
    return this.dashboardService.getForUser(user.id);
  }
}

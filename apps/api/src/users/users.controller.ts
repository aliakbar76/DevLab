import { Controller, Get, Param } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AdminOnly } from '../auth/admin.decorator';
import { ApiAdminErrors, ApiNotFoundError, ApiOkJson } from '../openapi/api-responses';
import { UsersService } from './users.service';

@ApiTags('users')
@ApiBearerAuth('bearer')
@AdminOnly()
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  @ApiOkJson('All users, admin only')
  @ApiAdminErrors()
  list() {
    return this.usersService.list();
  }

  @Get(':id')
  @ApiOkJson('User details, admin only')
  @ApiAdminErrors()
  @ApiNotFoundError()
  getById(@Param('id') id: string) {
    return this.usersService.getById(id);
  }
}

import { Controller, Get, Header } from '@nestjs/common';

import { AllowBasicAuth, Roles } from '@/src/auth/auth.decorator';
import { ADMINISTRATION_ROLE, DIAGNOSTICS_ROLE } from '@/src/auth/auth.dto';

import {
  DatabaseOverviewService,
  TableOverview,
  UserActivity,
} from './database-overview.service';

/** Developer-facing: how many rows the major tables have and when one was last created or changed, shown on the debug page */
@Controller('database-overview')
@Roles(ADMINISTRATION_ROLE, DIAGNOSTICS_ROLE)
@AllowBasicAuth()
export class DatabaseOverviewController {
  constructor(private databaseOverviewService: DatabaseOverviewService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  getOverview(): Promise<TableOverview[]> {
    return this.databaseOverviewService.getOverview();
  }

  /** The device of the latest page load of each user, the most recent first, with the latest use of their AI assistants */
  @Get('last-page-loads')
  @Header('Cache-Control', 'no-store')
  getLastPageLoads(): Promise<UserActivity[]> {
    return this.databaseOverviewService.getLastPageLoads();
  }
}

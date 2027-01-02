import { Controller, Get, Header } from '@nestjs/common';

import { RequirePermission } from '@/src/auth/auth.decorator';
import { PERMISSION } from '@/src/auth/permissions';

import {
  DatabaseOverviewService,
  TableOverview,
  UserActivity,
} from './database-overview.service';

/** Developer-facing: how many rows the major tables have and when one was last created or changed, shown on the debug page */
@Controller('database-overview')
@RequirePermission(PERMISSION.DEBUG)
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

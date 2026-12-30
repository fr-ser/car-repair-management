import { Controller, Get, Header } from '@nestjs/common';

import { LastPageLoad } from '@/src/generated/prisma/client';

import { AllowBasicAuth, Roles } from '@/src/auth/auth.decorator';
import { ADMINISTRATION_ROLE, READ_ONLY_ROLE } from '@/src/auth/auth.dto';

import {
  DatabaseOverviewService,
  TableOverview,
} from './database-overview.service';

/** Developer-facing: how many rows the major tables have and when one was last created or changed, shown on the debug page */
@Controller('database-overview')
@Roles(ADMINISTRATION_ROLE, READ_ONLY_ROLE)
@AllowBasicAuth()
export class DatabaseOverviewController {
  constructor(private databaseOverviewService: DatabaseOverviewService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  getOverview(): Promise<TableOverview[]> {
    return this.databaseOverviewService.getOverview();
  }

  /** The device of the latest page load of each user, the most recent first */
  @Get('last-page-loads')
  @Header('Cache-Control', 'no-store')
  getLastPageLoads(): Promise<LastPageLoad[]> {
    return this.databaseOverviewService.getLastPageLoads();
  }
}

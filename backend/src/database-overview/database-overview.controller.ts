import { Controller, Get, Header } from '@nestjs/common';

import { AllowBasicAuth, Roles } from '@/src/auth/auth.decorator';
import { ADMINISTRATION_ROLE, READ_ONLY_ROLE } from '@/src/auth/auth.dto';

import {
  DatabaseOverviewService,
  EntityOverview,
} from './database-overview.service';

/** Developer-facing: how many rows the major tables have and when the newest one was created, shown on the debug page */
@Controller('database-overview')
@Roles(ADMINISTRATION_ROLE, READ_ONLY_ROLE)
@AllowBasicAuth()
export class DatabaseOverviewController {
  constructor(private databaseOverviewService: DatabaseOverviewService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  getOverview(): Promise<EntityOverview[]> {
    return this.databaseOverviewService.getOverview();
  }
}

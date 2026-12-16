import { Module } from '@nestjs/common';

import { DatabaseOverviewController } from './database-overview.controller';
import { DatabaseOverviewService } from './database-overview.service';

@Module({
  controllers: [DatabaseOverviewController],
  providers: [DatabaseOverviewService],
})
export class DatabaseOverviewModule {}

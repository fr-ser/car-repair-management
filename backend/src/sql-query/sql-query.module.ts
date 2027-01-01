import { Module } from '@nestjs/common';

import { SqlQueryController } from './sql-query.controller';
import { SqlQueryService } from './sql-query.service';

@Module({
  controllers: [SqlQueryController],
  providers: [SqlQueryService],
  exports: [SqlQueryService],
})
export class SqlQueryModule {}

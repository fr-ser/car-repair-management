import { Module } from '@nestjs/common';

import { LogsModule } from '@/src/app-logs/logs.module';
import { ArticlesModule } from '@/src/articles/articles.module';
import { CarsModule } from '@/src/cars/cars.module';
import { ClientsModule } from '@/src/clients/clients.module';
import { DocumentsModule } from '@/src/documents/documents.module';
import { OAuthModule } from '@/src/oauth/oauth.module';
import { OrdersModule } from '@/src/orders/orders.module';
import { SqlQueryModule } from '@/src/sql-query/sql-query.module';

import { DocumentPdfController } from './document-pdf.controller';
import { McpAdministrationTools } from './mcp-administration-tools';
import { McpDeletion } from './mcp-deletion';
import { McpReadTools } from './mcp-read-tools';
import { McpWriteTools } from './mcp-write-tools';
import { McpController } from './mcp.controller';
import { McpService } from './mcp.service';

@Module({
  imports: [
    OAuthModule,
    ArticlesModule,
    CarsModule,
    ClientsModule,
    DocumentsModule,
    LogsModule,
    OrdersModule,
    SqlQueryModule,
  ],
  controllers: [McpController, DocumentPdfController],
  providers: [
    McpService,
    McpAdministrationTools,
    McpDeletion,
    McpReadTools,
    McpWriteTools,
  ],
})
export class McpModule {}

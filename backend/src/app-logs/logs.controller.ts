import { Controller, Get, Header, Query, Res } from '@nestjs/common';
import type { Response } from 'express';

import { AllowBasicAuth, Roles } from '@/src/auth/auth.decorator';
import { ADMINISTRATION_ROLE, DIAGNOSTICS_ROLE } from '@/src/auth/auth.dto';

import { LogsQueryDto } from './logs.dto';
import { LogsService } from './logs.service';

/**
 * Developer-facing access to the application log, so it can be read without SSH.
 * Open e.g. `/api/logs?grep=error&ignoreCase=true&context=5` in a browser logged in as the administration user.
 */
@Controller('logs')
@Roles(ADMINISTRATION_ROLE, DIAGNOSTICS_ROLE)
@AllowBasicAuth()
export class LogsController {
  constructor(private logsService: LogsService) {}

  @Get()
  @Header('Content-Type', 'text/plain; charset=utf-8')
  @Header('Cache-Control', 'no-store')
  async getLogs(
    @Query() query: LogsQueryDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<string> {
    if (query.download) {
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      response.setHeader(
        'Content-Disposition',
        `attachment; filename="car-repair-${timestamp}.log"`,
      );
    }
    return this.logsService.getLogs(query);
  }
}

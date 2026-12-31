import { Controller, Get, Header } from '@nestjs/common';

import { AllowBasicAuth, Roles } from '@/src/auth/auth.decorator';
import { ADMINISTRATION_ROLE, DIAGNOSTICS_ROLE } from '@/src/auth/auth.dto';

import { Fail2banService, Fail2banStatus } from './fail2ban.service';

/**
 * Developer-facing: the jails, their configuration and the current bans of fail2ban, which blocks IP addresses after failed logins,
 * shown on the debug page (see "fail2ban" in deployment-car-repair/README.md).
 * Like the logs, as the bans name the IP addresses of the failed logins.
 */
@Controller('fail2ban')
@Roles(ADMINISTRATION_ROLE, DIAGNOSTICS_ROLE)
@AllowBasicAuth()
export class Fail2banController {
  constructor(private fail2banService: Fail2banService) {}

  @Get('status')
  @Header('Cache-Control', 'no-store')
  getStatus(): Promise<Fail2banStatus> {
    return this.fail2banService.getStatus();
  }
}

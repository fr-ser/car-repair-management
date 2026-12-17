import { Module } from '@nestjs/common';

import { Fail2banController } from './fail2ban.controller';
import { Fail2banService } from './fail2ban.service';

@Module({
  controllers: [Fail2banController],
  providers: [Fail2banService],
})
export class Fail2banModule {}

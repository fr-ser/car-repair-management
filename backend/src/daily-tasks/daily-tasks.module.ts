import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';

import { BackupService } from './backup.service';
import { DailyTasksController } from './daily-tasks.controller';
import { DailyTasksService } from './daily-tasks.service';
import { DropboxService } from './dropbox.service';
import { DynDnsService } from './dyndns.service';
import { EmailService } from './email.service';
import { LogRotationService } from './log-rotation.service';
import { NotificationsService } from './notifications.service';

@Module({
  imports: [ScheduleModule.forRoot()],
  controllers: [DailyTasksController],
  providers: [
    DailyTasksService,
    NotificationsService,
    BackupService,
    EmailService,
    DropboxService,
    LogRotationService,
    DynDnsService,
  ],
})
export class DailyTasksModule {}

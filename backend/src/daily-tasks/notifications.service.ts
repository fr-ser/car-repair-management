import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import dayjs from 'dayjs';

import { PrismaService } from '@/src/prisma/prisma.service';

import { EmailService } from './email.service';

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    private prisma: PrismaService,
    private emailService: EmailService,
    private configService: ConfigService,
  ) {}

  async run(today: dayjs.Dayjs = dayjs()): Promise<void> {
    await this.sendBirthdayReminder(today);
  }

  async sendBirthdayReminder(today: dayjs.Dayjs = dayjs()): Promise<void> {
    const clients = await this.prisma.client.findMany({
      where: { birthday: { not: null } },
    });

    const matches = clients.filter((c) => isBirthdayToday(c.birthday!, today));

    if (matches.length === 0) {
      this.logger.log('Birthday reminder: no birthdays today');
      return;
    }

    const lines = matches.map((c) => {
      const name =
        [c.firstName, c.lastName].filter(Boolean).join(' ') ||
        c.company ||
        `Client ${c.id}`;
      return `- ${name} (${c.birthday})`;
    });

    const to = this.configService.get<string>('APP_MAIL_NOTIFICATION_TO');
    if (!to) {
      this.logger.error(
        'Birthday reminder not sent: APP_MAIL_NOTIFICATION_TO is not set',
      );
      return;
    }
    await this.emailService.send({
      to,
      subject: `Geburtstag: ${matches.length} Kunde(n) haben heute Geburtstag`,
      text: `Folgende Kunden haben heute (${today.format('DD.MM.YYYY')}) Geburtstag:\n\n${lines.join('\n')}`,
    });

    this.logger.log(`Birthday reminder sent for ${matches.length} client(s)`);
  }

  async sendTuevReminder(today: dayjs.Dayjs = dayjs()): Promise<void> {
    const cars = await this.prisma.car.findMany({
      where: { inspectionDate: { not: null } },
      include: { client: true },
    });

    const matches = cars.filter((car) => {
      const date = dayjs(car.inspectionDate);
      return date.year() === today.year() && date.month() === today.month();
    });

    if (matches.length === 0) {
      this.logger.log('TÜV reminder: no inspections due this month');
      return;
    }

    const lines = matches.map((car) => {
      const owner = car.client
        ? [car.client.firstName, car.client.lastName]
            .filter(Boolean)
            .join(' ') ||
          car.client.company ||
          `Client ${car.client.id}`
        : 'kein Kunde';
      return `- ${car.licensePlate} ${car.manufacturer} ${car.model} (${car.inspectionDate}) — ${owner}`;
    });

    const to = this.configService.get<string>('APP_MAIL_NOTIFICATION_TO');
    if (!to) {
      this.logger.error(
        'TÜV reminder not sent: APP_MAIL_NOTIFICATION_TO is not set',
      );
      return;
    }
    await this.emailService.send({
      to,
      subject: `TÜV: ${matches.length} Fahrzeug(e) zur Hauptuntersuchung fällig`,
      text: `Folgende Fahrzeuge haben diesen Monat (${today.format('MM/YYYY')}) TÜV:\n\n${lines.join('\n')}`,
    });

    this.logger.log(`TÜV reminder sent for ${matches.length} car(s)`);
  }
}

/** Birthdays on 29 February are celebrated on 28 February in years without a leap day */
function isBirthdayToday(birthday: string, today: dayjs.Dayjs): boolean {
  const [, month, day] = birthday.split('-').map(Number);
  const todayMonth = today.month() + 1;
  if (month === todayMonth && day === today.date()) return true;
  const isLeapYear = dayjs(`${today.year()}-02-29`).date() === 29;
  return (
    month === 2 &&
    day === 29 &&
    !isLeapYear &&
    todayMonth === 2 &&
    today.date() === 28
  );
}

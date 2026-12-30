import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import dayjs from 'dayjs';
import { describe, expect, it, vi } from 'vitest';

import { PrismaService } from '@/src/prisma/prisma.service';

import { EmailService } from './email.service';
import { NotificationsService } from './notifications.service';

const mockPrisma = {
  car: { findMany: vi.fn() },
};

const mockEmailService = { send: vi.fn() };

const mockConfigService = {
  get: vi.fn().mockReturnValue('notify@example.com'),
};

function makeService() {
  return new NotificationsService(
    mockPrisma as unknown as PrismaService,
    mockEmailService as unknown as EmailService,
    mockConfigService as unknown as ConfigService,
  );
}

describe('NotificationsService.sendTuevReminder', () => {
  it('sends email when cars have inspection due this month', async () => {
    const today = dayjs('2024-03-10');
    mockPrisma.car.findMany.mockResolvedValue([
      {
        id: 1,
        licensePlate: 'B-AB 123',
        manufacturer: 'VW',
        model: 'Golf',
        inspectionDate: '2024-03-20',
        client: { id: 1, firstName: 'Max', lastName: 'Smith', company: null },
      },
    ]);

    await makeService().sendTuevReminder(today);

    expect(mockEmailService.send).toHaveBeenCalledOnce();
    const [options] = mockEmailService.send.mock.calls[0] as [
      { subject: string },
    ];
    expect(options.subject).toContain('TÜV');
  });

  it('skips the email and logs an error when APP_MAIL_NOTIFICATION_TO is not set', async () => {
    mockPrisma.car.findMany.mockResolvedValue([
      { id: 1, licensePlate: 'B-AB 123', inspectionDate: '2024-03-20' },
    ]);
    mockConfigService.get.mockReturnValueOnce(undefined);
    const logError = vi.spyOn(Logger.prototype, 'error');

    await makeService().sendTuevReminder(dayjs('2024-03-10'));

    expect(mockEmailService.send).not.toHaveBeenCalled();
    expect(logError).toHaveBeenCalledWith(
      'TÜV reminder not sent: APP_MAIL_NOTIFICATION_TO is not set',
    );
  });

  it('does not send email when no cars have inspection due this month', async () => {
    const today = dayjs('2024-03-10');
    mockPrisma.car.findMany.mockResolvedValue([
      {
        id: 1,
        licensePlate: 'B-AB 123',
        manufacturer: 'VW',
        model: 'Golf',
        inspectionDate: '2024-05-10',
        client: null,
      },
    ]);

    await makeService().sendTuevReminder(today);

    expect(mockEmailService.send).not.toHaveBeenCalled();
  });

  it('only matches cars in the exact year and month', async () => {
    const today = dayjs('2024-03-10');
    mockPrisma.car.findMany.mockResolvedValue([
      // same month but different year — should not match
      {
        id: 1,
        licensePlate: 'B-AB 123',
        manufacturer: 'VW',
        model: 'Golf',
        inspectionDate: '2023-03-15',
        client: null,
      },
    ]);

    await makeService().sendTuevReminder(today);

    expect(mockEmailService.send).not.toHaveBeenCalled();
  });
});

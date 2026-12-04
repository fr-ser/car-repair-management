import { Logger } from '@nestjs/common';
import dayjs from 'dayjs';
import { describe, expect, it, vi } from 'vitest';

import { renderPDF } from '@/src/documents/renderPDF';
import { embedZugferd } from '@/src/documents/zugferd';

import { BackupService } from './backup.service';

vi.mock('@/src/documents/renderPDF', () => ({ renderPDF: vi.fn() }));
vi.mock('@/src/documents/zugferd', () => ({ embedZugferd: vi.fn() }));

describe('BackupService.backupDocuments', () => {
  it('backs up later documents and retries failures without advancing the checkpoint', async () => {
    const docs = [
      {
        id: 1,
        type: 'invoice',
        documentDate: '2026-01-01',
        documentNumber: '1',
      },
      {
        id: 2,
        type: 'invoice',
        documentDate: '2026-01-02',
        documentNumber: '2',
      },
    ];
    const prisma = { document: { findMany: vi.fn().mockResolvedValue(docs) } };
    const dropbox = {
      downloadFile: vi
        .fn()
        .mockResolvedValue(Buffer.from('2025-01-01T00:00:00Z')),
      uploadFile: vi.fn().mockResolvedValue(undefined),
    };
    const service = new BackupService(
      prisma as never,
      dropbox as never,
      {} as never,
      {} as never,
    );
    const pdf = Buffer.from('PDF');
    vi.mocked(renderPDF).mockResolvedValue(pdf);
    vi.mocked(embedZugferd)
      .mockRejectedValueOnce(new Error('Invalid invoice'))
      .mockResolvedValue(pdf);
    const logger = vi
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => {});

    await expect(service.backupDocuments()).rejects.toThrow(
      'Document backup failed',
    );
    expect(dropbox.uploadFile).toHaveBeenCalledWith(
      '/backups/dokumente/2026/2.pdf',
      pdf,
    );
    expect(dropbox.uploadFile).not.toHaveBeenCalledWith(
      '/backups/dokumente/.status.txt',
      expect.anything(),
    );
    expect(logger).toHaveBeenCalled();

    await service.backupDocuments();
    expect(dropbox.uploadFile).toHaveBeenCalledWith(
      '/backups/dokumente/2026/1.pdf',
      pdf,
    );
    expect(dropbox.uploadFile).toHaveBeenCalledWith(
      '/backups/dokumente/.status.txt',
      expect.any(String),
    );
    logger.mockRestore();
  });
});

describe('BackupService.run', () => {
  function makeService() {
    const emailService = { send: vi.fn().mockResolvedValue(undefined) };
    const configService = {
      getOrThrow: vi.fn().mockReturnValue('admin@example.com'),
    };
    const service = new BackupService(
      {} as never,
      {} as never,
      configService as never,
      emailService as never,
    );
    return { service, emailService };
  }

  it('does not send an email when the backup succeeds', async () => {
    const { service, emailService } = makeService();
    vi.spyOn(service, 'backupDatabase').mockResolvedValue();
    vi.spyOn(service, 'backupDocuments').mockResolvedValue();

    await service.run(dayjs('2026-03-15'));

    expect(emailService.send).not.toHaveBeenCalled();
  });

  it('emails the administrator and rethrows when a backup fails', async () => {
    const { service, emailService } = makeService();
    vi.spyOn(service, 'backupDatabase').mockRejectedValue(
      new Error('Dropbox unreachable'),
    );
    const backupDocuments = vi
      .spyOn(service, 'backupDocuments')
      .mockResolvedValue();

    await expect(service.run(dayjs('2026-03-15'))).rejects.toThrow(
      'Backup failed',
    );

    expect(backupDocuments).toHaveBeenCalled();
    expect(emailService.send).toHaveBeenCalledOnce();
    const [options] = emailService.send.mock.calls[0] as [
      { to: string; subject: string; text: string },
    ];
    expect(options.to).toBe('admin@example.com');
    expect(options.subject).toContain('Backup fehlgeschlagen');
    expect(options.text).toContain('Dropbox unreachable');
  });

  it('still rethrows the backup error when sending the email fails', async () => {
    const { service, emailService } = makeService();
    emailService.send.mockRejectedValue(new Error('SMTP down'));
    vi.spyOn(service, 'backupDatabase').mockResolvedValue();
    vi.spyOn(service, 'backupDocuments').mockRejectedValue(
      new Error('Render failed'),
    );
    const logger = vi
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => {});

    await expect(service.run(dayjs('2026-03-15'))).rejects.toThrow(
      'Backup failed',
    );
    expect(logger).toHaveBeenCalledWith(
      'Failed to send backup failure email',
      expect.any(String),
    );
    logger.mockRestore();
  });
});

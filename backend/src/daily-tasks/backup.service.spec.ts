import { Logger } from '@nestjs/common';
import Database from 'better-sqlite3';
import dayjs from 'dayjs';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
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
        createdAt: new Date('2026-01-01T10:00:00Z'),
      },
      {
        id: 2,
        type: 'invoice',
        documentDate: '2026-01-02',
        documentNumber: '2',
        createdAt: new Date('2026-01-02T10:00:00Z'),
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
    // the logger prints nothing in tests (see src/test-setup.ts)
    const logger = vi.spyOn(Logger.prototype, 'error');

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
    // the checkpoint is the newest document, not the time of the run
    expect(dropbox.uploadFile).toHaveBeenCalledWith(
      '/backups/dokumente/.status.txt',
      '2026-01-02T10:00:00.000Z',
    );
  });

  it('keeps the checkpoint when there are no new documents', async () => {
    const prisma = { document: { findMany: vi.fn().mockResolvedValue([]) } };
    const dropbox = {
      downloadFile: vi
        .fn()
        .mockResolvedValue(Buffer.from('2025-01-01T00:00:00Z')),
      uploadFile: vi.fn(),
    };
    const service = new BackupService(
      prisma as never,
      dropbox as never,
      {} as never,
      {} as never,
    );

    await service.backupDocuments();

    expect(prisma.document.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { createdAt: { gt: new Date('2025-01-01T00:00:00Z') } },
      }),
    );
    expect(dropbox.uploadFile).not.toHaveBeenCalled();
  });

  it('fails instead of backing up every document when the checkpoint cannot be read', async () => {
    const prisma = { document: { findMany: vi.fn() } };
    const dropbox = {
      downloadFile: vi.fn().mockRejectedValue(new Error('network down')),
    };
    const service = new BackupService(
      prisma as never,
      dropbox as never,
      {} as never,
      {} as never,
    );

    await expect(service.backupDocuments()).rejects.toThrow('network down');
    expect(prisma.document.findMany).not.toHaveBeenCalled();
  });
});

describe('BackupService.backupDatabase', () => {
  it('uploads a consistent copy of the database', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'backup-test-'));
    const dbPath = join(directory, 'source.db');
    const source = new Database(dbPath);
    source.exec("CREATE TABLE t (v TEXT); INSERT INTO t VALUES ('kept');");
    source.close();

    const dropbox = {
      uploadFile: vi.fn().mockResolvedValue(undefined),
      listFiles: vi.fn().mockResolvedValue([]),
    };
    const configService = { get: vi.fn().mockReturnValue(`file:${dbPath}`) };
    const service = new BackupService(
      {} as never,
      dropbox as never,
      configService as never,
      {} as never,
    );

    await service.backupDatabase(dayjs('2026-03-15'));

    const [path, content] = dropbox.uploadFile.mock.calls[0] as [
      string,
      Buffer,
    ];
    expect(path).toBe('/backups/db/2026-03-15.db');
    const copy = new Database(content);
    expect(copy.prepare('SELECT v FROM t').get()).toEqual({ v: 'kept' });
    copy.close();
    rmSync(directory, { recursive: true });
  });
});

describe('BackupService.run', () => {
  function makeService(adminEmail = 'admin@example.com') {
    const emailService = { send: vi.fn().mockResolvedValue(undefined) };
    const configService = { get: vi.fn().mockReturnValue(adminEmail) };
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

  it('skips the email and logs an error when APP_MAIL_ADMIN_TO is not set', async () => {
    const { service, emailService } = makeService('');
    vi.spyOn(service, 'backupDatabase').mockRejectedValue(
      new Error('Dropbox unreachable'),
    );
    vi.spyOn(service, 'backupDocuments').mockResolvedValue();
    const logError = vi.spyOn(Logger.prototype, 'error');

    await expect(service.run(dayjs('2026-03-15'))).rejects.toThrow(
      'Backup failed',
    );
    expect(emailService.send).not.toHaveBeenCalled();
    expect(logError).toHaveBeenCalledWith(
      'No backup failure email sent: APP_MAIL_ADMIN_TO is not set',
    );
  });

  it('still rethrows the backup error when sending the email fails', async () => {
    const { service, emailService } = makeService();
    emailService.send.mockRejectedValue(new Error('SMTP down'));
    vi.spyOn(service, 'backupDatabase').mockResolvedValue();
    vi.spyOn(service, 'backupDocuments').mockRejectedValue(
      new Error('Render failed'),
    );
    // the logger prints nothing in tests (see src/test-setup.ts)
    const logger = vi.spyOn(Logger.prototype, 'error');

    await expect(service.run(dayjs('2026-03-15'))).rejects.toThrow(
      'Backup failed',
    );
    expect(logger).toHaveBeenCalledWith(
      'Failed to send backup failure email',
      expect.any(String),
    );
  });
});

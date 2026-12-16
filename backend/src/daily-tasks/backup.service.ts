import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Database from 'better-sqlite3';
import dayjs from 'dayjs';
import fs from 'fs';
import path from 'path';

import { renderPDF } from '@/src/documents/renderPDF';
import { embedZugferd } from '@/src/documents/zugferd';
import { PrismaService } from '@/src/prisma/prisma.service';

import { DropboxService } from './dropbox.service';
import { EmailService } from './email.service';

const DB_BACKUP_FOLDER = '/backups/db';
const DOC_BACKUP_FOLDER = '/backups/dokumente';
const STATUS_FILE = `${DOC_BACKUP_FOLDER}/.status.txt`;

@Injectable()
export class BackupService {
  private readonly logger = new Logger(BackupService.name);

  constructor(
    private prisma: PrismaService,
    private dropbox: DropboxService,
    private configService: ConfigService,
    private emailService: EmailService,
  ) {}

  async run(today: dayjs.Dayjs = dayjs()): Promise<void> {
    const results = await Promise.allSettled([
      this.backupDatabase(today),
      this.backupDocuments(),
    ]);
    const failures = results
      .filter((r) => r.status === 'rejected')
      .map((r) => r.reason as unknown);

    if (failures.length === 0) return;

    const error = new AggregateError(failures, 'Backup failed');
    await this.notifyAdmin(today, failures);
    throw error;
  }

  private async notifyAdmin(
    today: dayjs.Dayjs,
    failures: unknown[],
  ): Promise<void> {
    const to = this.configService.get<string>('APP_MAIL_ADMIN_TO');
    if (!to) {
      this.logger.error(
        'No backup failure email sent: APP_MAIL_ADMIN_TO is not set',
      );
      return;
    }
    const details = failures.map(describeError).join('\n\n');
    try {
      await this.emailService.send({
        to,
        subject: `Backup fehlgeschlagen (${today.format('DD.MM.YYYY')})`,
        text: `Das Backup vom ${today.format('DD.MM.YYYY')} ist fehlgeschlagen:\n\n${details}`,
      });
    } catch (error) {
      this.logger.error(
        'Failed to send backup failure email',
        error instanceof Error ? error.stack : String(error),
      );
    }
  }

  // ── DB backup ─────────────────────────────────────────────────────────────

  async backupDatabase(today: dayjs.Dayjs = dayjs()): Promise<void> {
    const dbUrl = this.configService.get<string>('DATABASE_URL') ?? '';
    const dbPath = dbUrl.replace(/^file:/, '');
    const absolutePath = path.resolve(process.cwd(), dbPath);

    if (!fs.existsSync(absolutePath)) {
      throw new Error(`DB backup failed — file not found: ${absolutePath}`);
    }

    // Copying the file directly could catch a write half-way; serialize() reads a consistent snapshot
    const database = new Database(absolutePath, {
      readonly: true,
      fileMustExist: true,
    });
    let content: Buffer;
    try {
      content = database.serialize();
    } finally {
      database.close();
    }
    const filename = `${today.format('YYYY-MM-DD')}.db`;

    await this.dropbox.uploadFile(`${DB_BACKUP_FOLDER}/${filename}`, content);
    this.logger.log(`DB backup uploaded: ${filename}`);

    await this.pruneDbBackups(today);
  }

  private async pruneDbBackups(today: dayjs.Dayjs): Promise<void> {
    const files = await this.dropbox.listFiles(DB_BACKUP_FOLDER);
    const dateFiles = files
      .filter((f) => /^\d{4}-\d{2}-\d{2}\.db$/.test(f))
      .map((f) => ({ name: f, date: dayjs(f.replace('.db', '')) }))
      .filter((f) => f.date.isValid())
      .sort((a, b) => (a.date.isBefore(b.date) ? -1 : 1));

    const keep = new Set<string>();

    // Last 14 days
    for (let i = 0; i < 14; i++) {
      keep.add(`${today.subtract(i, 'day').format('YYYY-MM-DD')}.db`);
    }

    // Latest per month in the current year
    const byMonth = new Map<string, (typeof dateFiles)[0]>();
    for (const f of dateFiles) {
      if (f.date.year() === today.year()) {
        const key = f.date.format('YYYY-MM');
        const existing = byMonth.get(key);
        if (!existing || f.date.isAfter(existing.date)) byMonth.set(key, f);
      }
    }
    for (const f of byMonth.values()) keep.add(f.name);

    // Latest per year for past years
    const byYear = new Map<string, (typeof dateFiles)[0]>();
    for (const f of dateFiles) {
      if (f.date.year() < today.year()) {
        const key = String(f.date.year());
        const existing = byYear.get(key);
        if (!existing || f.date.isAfter(existing.date)) byYear.set(key, f);
      }
    }
    for (const f of byYear.values()) keep.add(f.name);

    for (const f of dateFiles) {
      if (!keep.has(f.name)) {
        await this.dropbox.deleteFile(`${DB_BACKUP_FOLDER}/${f.name}`);
        this.logger.log(`DB backup pruned: ${f.name}`);
      }
    }
  }

  // ── Document backup ───────────────────────────────────────────────────────

  async backupDocuments(): Promise<void> {
    const lastRunAt = await this.readLastRunTimestamp();

    const documents = await this.prisma.document.findMany({
      where: lastRunAt ? { createdAt: { gt: lastRunAt } } : undefined,
      include: { positions: { orderBy: { sortOrder: 'asc' } } },
      orderBy: { createdAt: 'asc' },
    });

    if (documents.length === 0) {
      this.logger.log('Document backup: no new documents since last run');
      return;
    }

    const failures: Error[] = [];
    for (const doc of documents) {
      try {
        let pdf = await renderPDF(doc);
        if (doc.type === 'invoice') {
          pdf = await embedZugferd(pdf, doc);
        }
        const year = doc.documentDate.slice(0, 4);
        const filename = `${doc.documentNumber ?? doc.id}.pdf`;
        await this.dropbox.uploadFile(
          `${DOC_BACKUP_FOLDER}/${year}/${filename}`,
          pdf,
        );
        this.logger.log(`Document backup uploaded: ${year}/${filename}`);
      } catch (error) {
        const failure = new Error(`Document backup failed for ${doc.id}`, {
          cause: error,
        });
        this.logger.error(
          failure.message,
          error instanceof Error ? error.stack : String(error),
        );
        failures.push(failure);
      }
    }

    if (failures.length > 0) {
      // Keep the checkpoint unchanged so failed documents are retried.
      throw new AggregateError(failures, 'Document backup failed');
    }

    // The checkpoint is the newest backed up document rather than the current time,
    // so documents created while this run was uploading are picked up by the next run.
    await this.writeCheckpoint(documents[documents.length - 1].createdAt);
    this.logger.log(
      `Document backup complete — ${documents.length} file(s) uploaded`,
    );
  }

  private async readLastRunTimestamp(): Promise<Date | null> {
    const raw = await this.dropbox.downloadFile(STATUS_FILE);
    if (!raw) return null;
    const ts = raw.toString('utf-8').trim();
    const date = new Date(ts);
    return isNaN(date.getTime()) ? null : date;
  }

  private async writeCheckpoint(lastBackedUpAt: Date): Promise<void> {
    await this.dropbox.uploadFile(STATUS_FILE, lastBackedUpAt.toISOString());
  }
}

function describeError(error: unknown): string {
  if (error instanceof AggregateError) {
    return [error.message, ...error.errors.map(describeError)].join('\n');
  }
  if (error instanceof Error) {
    const cause = error.cause
      ? `\n  Ursache: ${describeError(error.cause)}`
      : '';
    return `- ${error.message}${cause}`;
  }
  return `- ${String(error)}`;
}

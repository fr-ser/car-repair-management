import { InvoiceService } from '@e-invoice-eu/core';
import { Logger } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { warmUpPdf } from './warm-up-pdf';

describe('warmUpPdf', () => {
  const log = vi.fn();
  const warn = vi.fn();

  beforeEach(() => {
    vi.spyOn(Logger.prototype, 'log').mockImplementation(log);
    vi.spyOn(Logger.prototype, 'warn').mockImplementation(warn);
  });

  it('creates a complete sample invoice', async () => {
    const generate = vi.spyOn(InvoiceService.prototype, 'generate');

    await warmUpPdf();

    expect(generate).toHaveBeenCalledTimes(1);
    expect(log).toHaveBeenCalledWith(expect.stringContaining('PDF warm-up'));
    expect(warn).not.toHaveBeenCalled();
  });

  it('does not stop the start of the app if it fails', async () => {
    vi.spyOn(InvoiceService.prototype, 'generate').mockRejectedValue(
      new Error('broken'),
    );

    await expect(warmUpPdf()).resolves.toBeUndefined();

    expect(warn).toHaveBeenCalledWith(expect.stringContaining('broken'));
  });
});

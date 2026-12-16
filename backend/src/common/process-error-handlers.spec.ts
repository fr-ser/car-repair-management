import { Logger } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { registerProcessErrorHandlers } from './process-error-handlers';

describe('registerProcessErrorHandlers', () => {
  const handlers = new Map<string, (error: unknown) => void>();
  let fatal: ReturnType<typeof vi.fn>;
  let exit: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    handlers.clear();
    // collect the handlers instead of registering them on the test runner's process
    vi.spyOn(process, 'on').mockImplementation(((
      event: string,
      handler: (error: unknown) => void,
    ) => {
      handlers.set(event, handler);
      return process;
    }) as typeof process.on);
    exit = vi
      .spyOn(process, 'exit')
      .mockImplementation((() => undefined) as typeof process.exit);
    fatal = vi.fn();
    registerProcessErrorHandlers({ fatal } as unknown as Logger);
  });

  it('logs an uncaught exception as fatal and exits', () => {
    const error = new Error('boom');
    handlers.get('uncaughtException')!(error);

    expect(fatal).toHaveBeenCalledWith('Uncaught exception', error);
    expect(exit).toHaveBeenCalledWith(1);
  });

  it('logs an unhandled promise rejection as fatal and exits', () => {
    handlers.get('unhandledRejection')!('not an error');

    expect(fatal).toHaveBeenCalledWith(
      'Unhandled promise rejection',
      'not an error',
    );
    expect(exit).toHaveBeenCalledWith(1);
  });
});

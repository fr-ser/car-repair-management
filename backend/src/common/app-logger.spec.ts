import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AppLogger } from './app-logger';

// e.g. "[Nest] 123  - 2024-06-30T14:23:45.678+02:00   ERROR [Test] "
const PREFIX =
  /^\[Nest\] \d+ +- \d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}[+-]\d{2}:\d{2} +/;

describe('AppLogger', () => {
  let output: string[];

  beforeEach(() => {
    output = [];
    const capture = (chunk: string | Uint8Array) => {
      output.push(String(chunk));
      return true;
    };
    vi.spyOn(process.stdout, 'write').mockImplementation(capture);
    vi.spyOn(process.stderr, 'write').mockImplementation(capture);
  });

  const logger = () => new AppLogger('Test', { colors: false });
  const lines = () => output.join('').split('\n').slice(0, -1);

  it('prefixes a line with pid, timestamp in German time, level and context', () => {
    logger().log('hello');

    expect(lines()).toHaveLength(1);
    expect(lines()[0]).toMatch(PREFIX);
    expect(lines()[0]).toMatch(/ LOG \[Test\] hello$/);
  });

  it('prefixes every line of a stack trace', () => {
    const error = new Error('boom');
    logger().error('Something failed', error.stack);

    expect(lines().length).toBeGreaterThan(2);
    for (const line of lines()) {
      expect(line).toMatch(PREFIX);
      expect(line).toContain(' ERROR [Test] ');
    }
    expect(lines()[0]).toMatch(/ ERROR \[Test\] Something failed$/);
    expect(lines()[1]).toMatch(/ ERROR \[Test\] Error: boom$/);
    expect(lines()[2]).toMatch(/ ERROR \[Test\] +at /);
  });

  it('prefixes every line of an error passed as message', () => {
    logger().error('Daily task failed', new Error('boom'));

    expect(lines().length).toBeGreaterThan(2);
    for (const line of lines()) {
      expect(line).toMatch(PREFIX);
      expect(line).toContain(' ERROR [Test] ');
    }
    expect(lines()[1]).toMatch(/ ERROR \[Test\] Error: boom$/);
  });

  it('prefixes every line of a multi-line message', () => {
    logger().warn('first\nsecond');

    expect(lines()).toHaveLength(2);
    expect(lines()[0]).toMatch(/ WARN \[Test\] first$/);
    expect(lines()[1]).toMatch(/ WARN \[Test\] second$/);
  });
});

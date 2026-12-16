import { BadRequestException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';

import { filterLogLines } from './logs.service';

const LINES = [
  'LOG request one',
  'ERROR something failed',
  '    at stack frame',
  'LOG request two',
  'WARN [non-browser] scanner',
  'LOG request three',
];

describe('filterLogLines', () => {
  it('returns all lines without a filter', () => {
    expect(filterLogLines(LINES, {})).toEqual(LINES);
  });

  it('keeps only lines matching grep as a regular expression', () => {
    expect(filterLogLines(LINES, { grep: 'ERROR|WARN' })).toEqual([
      'ERROR something failed',
      'WARN [non-browser] scanner',
    ]);
  });

  it('drops lines matching exclude', () => {
    expect(filterLogLines(LINES, { exclude: '^LOG' })).toEqual([
      'ERROR something failed',
      '    at stack frame',
      'WARN [non-browser] scanner',
    ]);
  });

  it('combines grep and exclude', () => {
    expect(filterLogLines(LINES, { grep: 'request', exclude: 'two' })).toEqual([
      'LOG request one',
      'LOG request three',
    ]);
  });

  it('matches case-insensitively with ignoreCase', () => {
    expect(filterLogLines(LINES, { grep: 'error' })).toEqual([]);
    expect(filterLogLines(LINES, { grep: 'error', ignoreCase: true })).toEqual([
      'ERROR something failed',
    ]);
  });

  it('adds context lines around matches without duplicating overlaps', () => {
    expect(filterLogLines(LINES, { grep: 'ERROR|two', context: 1 })).toEqual([
      'LOG request one',
      'ERROR something failed',
      '    at stack frame',
      'LOG request two',
      'WARN [non-browser] scanner',
    ]);
  });

  it('applies tail after filtering', () => {
    expect(filterLogLines(LINES, { grep: '^LOG', tail: 2 })).toEqual([
      'LOG request two',
      'LOG request three',
    ]);
  });

  describe('level', () => {
    const NEST_LINES = [
      '[Nest] 7  - 2026-12-16T06:00:00.000+01:00     LOG [HTTP] GET /api/errors - status:200',
      '[Nest] 7  - 2026-12-16T06:00:00.000+01:00    WARN [HTTP] [scanner] GET /.env',
      '[Nest] 7  - 2026-12-16T06:00:00.000+01:00   ERROR [ExceptionsHandler] boom',
      '[Nest] 7  - 2026-12-16T06:00:00.000+01:00   ERROR [ExceptionsHandler]     at stack frame',
      '[Nest] 7  - 2026-12-16T06:00:00.000+01:00   FATAL [Bootstrap] gone',
      'output without a prefix: ERROR',
    ];

    it('keeps lines of the level and more severe ones', () => {
      expect(filterLogLines(NEST_LINES, { level: 'error' })).toEqual(
        NEST_LINES.slice(2, 5),
      );
      expect(filterLogLines(NEST_LINES, { level: 'warn' })).toEqual(
        NEST_LINES.slice(1, 5),
      );
      expect(filterLogLines(NEST_LINES, { level: 'log' })).toEqual(
        NEST_LINES.slice(0, 5),
      );
    });

    it('combines with grep and context', () => {
      expect(
        filterLogLines(NEST_LINES, {
          level: 'error',
          grep: 'stack',
          context: 1,
        }),
      ).toEqual(NEST_LINES.slice(2, 5));
    });
  });

  it('rejects an invalid regular expression', () => {
    expect(() => filterLogLines(LINES, { grep: '(' })).toThrow(
      BadRequestException,
    );
  });
});

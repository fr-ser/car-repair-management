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

  it('rejects an invalid regular expression', () => {
    expect(() => filterLogLines(LINES, { grep: '(' })).toThrow(
      BadRequestException,
    );
  });
});

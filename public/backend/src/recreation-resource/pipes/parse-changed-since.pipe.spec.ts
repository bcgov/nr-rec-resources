import { BadRequestException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { ParseChangedSincePipe } from './parse-changed-since.pipe';

describe('ParseChangedSincePipe', () => {
  const pipe = new ParseChangedSincePipe();

  it('leaves an omitted value undefined', () => {
    expect(pipe.transform(undefined)).toBeUndefined();
  });

  it.each([
    ['2026-12-07T12:19:00-07:00', '2026-12-07T19:19:00.000Z'],
    ['2026-12-07T19:19:00Z', '2026-12-07T19:19:00.000Z'],
    ['2026-12-07', '2026-12-07T00:00:00.000Z'],
    ['2026-12-07T19:19:00', '2026-12-07T19:19:00.000Z'],
  ])('normalizes %s', (value, expected) => {
    expect(pipe.transform(value)?.toISOString()).toBe(expected);
  });

  it.each([
    '',
    'yesterday',
    '2026-02-30',
    '2026-12-07T25:00:00Z',
    ['2026-12-07'],
  ])('rejects invalid input %s', (value) =>
    expect(() => pipe.transform(value)).toThrow(BadRequestException),
  );
});

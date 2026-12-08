import { describe, expect, it } from 'vitest';
import {
  RESPONSE_EXCERPT_LENGTH,
  sanitizeContext,
  sanitizeUrl,
  toExcerpt,
} from '@shared/api/external-call/external-call.sanitize';

describe('sanitizeContext', () => {
  it('redacts sensitive keys', () => {
    expect(
      sanitizeContext({ accessToken: 'a', Authorization: 'b', id: 1 }),
    ).toEqual({
      accessToken: '[redacted]',
      Authorization: '[redacted]',
      id: 1,
    });
  });

  it('summarizes long arrays and truncates long strings', () => {
    const result = sanitizeContext({
      ids: Array.from({ length: 50 }, (_, i) => i),
      short: [1, 2],
      note: 'x'.repeat(250),
    });

    expect(result.ids).toBe('[array of 50]');
    expect(result.short).toEqual([1, 2]);
    expect(result.note).toBe(`${'x'.repeat(200)}…[+50 chars]`);
  });
  it('never logs geometry, only its size', () => {
    const result = sanitizeContext({
      geometry: { type: 'Polygon', coordinates: [[[1, 2]]] },
    });

    expect(result.geometry).toMatch(/^\[geometry \d+ chars\]$/);
  });

  it('replaces large objects and arrays with a summary', () => {
    const big = { notes: 'z'.repeat(300) };
    const result = sanitizeContext({
      big,
      bigList: [big, big],
      small: { id: 1 },
    });

    expect(result.big).toMatch(/^\[object \d+ chars\]$/);
    expect(result.bigList).toBe('[array of 2]');
    expect(result.small).toEqual({ id: 1 });
  });

  it('replaces binary values with their size', () => {
    expect(sanitizeContext({ pdf: Buffer.alloc(10) })).toEqual({
      pdf: '[binary 10 bytes]',
    });
  });
});

describe('sanitizeUrl', () => {
  it('redacts sensitive params and shortens long ones', () => {
    const url = sanitizeUrl(
      `https://maps.example/query?token=abc&geometry=${'1,'.repeat(100)}&f=json`,
    );

    expect(url).toBe(
      'https://maps.example/query?token=[redacted]&geometry=[200 chars]&f=json',
    );
  });

  it('falls back to a truncated string for non-urls', () => {
    expect(sanitizeUrl('not a url')).toBe('not a url');
  });
});

describe('toExcerpt', () => {
  it('returns undefined for empty bodies', () => {
    expect(toExcerpt(undefined)).toBeUndefined();
    expect(toExcerpt('')).toBeUndefined();
  });

  it('stringifies objects and collapses whitespace', () => {
    expect(toExcerpt({ a: 1 })).toBe('{"a":1}');
    expect(toExcerpt('line one\n   line two')).toBe('line one line two');
  });

  it('caps the excerpt length', () => {
    const excerpt = toExcerpt('y'.repeat(RESPONSE_EXCERPT_LENGTH + 20));

    expect(excerpt).toBe(`${'y'.repeat(RESPONSE_EXCERPT_LENGTH)}…[+20 chars]`);
  });
});

import { describe, expect, it } from 'vitest';
import {
  RESPONSE_EXCERPT_LENGTH,
  sanitizeContext,
  sanitizeUrl,
  toExcerpt,
} from '@shared/api/external-call/external-call.sanitize';

describe('sanitizeContext', () => {
  it('redacts sensitive keys at any depth', () => {
    expect(
      sanitizeContext({
        accessToken: 'a',
        nested: { Authorization: 'b', password: 'c', keep: 'd' },
      }),
    ).toEqual({
      accessToken: '[redacted]',
      nested: {
        Authorization: '[redacted]',
        password: '[redacted]',
        keep: 'd',
      },
    });
  });

  it('never logs geometry, only its size', () => {
    const result = sanitizeContext({
      geometry: { type: 'Polygon', coordinates: [[[1, 2]]] },
    });

    expect(result.geometry).toMatch(/^\[omitted \d+ bytes\]$/);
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

  it('drops credentials embedded in the url', () => {
    expect(sanitizeUrl('https://user:pass@host.example/path')).toBe(
      'https://host.example/path',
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

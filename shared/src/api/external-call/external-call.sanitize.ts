// keeps logs small and secret-free

const SENSITIVE_KEY = /secret|token|password|authorization|api[-_]?key/i;

const MAX_VALUE_LENGTH = 200;
const MAX_ARRAY_ITEMS = 10;
// ArcGIS puts geometries and id lists in the query string
const MAX_QUERY_VALUE_LENGTH = 100;

export const RESPONSE_EXCERPT_LENGTH = 500;
export const REDACTED = '[redacted]';

function truncate(value: string, max: number): string {
  return value.length > max
    ? `${value.slice(0, max)}…[+${value.length - max} chars]`
    : value;
}

// never log geometry, even small ones
const GEOMETRY_KEY = /^(geometry|geom|geojson|coordinates|wkt)$/i;

function jsonLength(value: unknown): number {
  try {
    return JSON.stringify(value)?.length ?? 0;
  } catch {
    return Infinity;
  }
}

function sanitizeValue(key: string, value: unknown): unknown {
  if (SENSITIVE_KEY.test(key)) return REDACTED;
  if (value === null || value === undefined) return value;
  if (GEOMETRY_KEY.test(key)) return `[geometry ${jsonLength(value)} chars]`;
  if (Buffer.isBuffer(value)) return `[binary ${value.length} bytes]`;
  if (typeof value === 'string') return truncate(value, MAX_VALUE_LENGTH);

  if (typeof value === 'object') {
    const length = jsonLength(value);
    if (Array.isArray(value)) {
      if (value.length > MAX_ARRAY_ITEMS || length > MAX_VALUE_LENGTH) {
        return `[array of ${value.length}]`;
      }
    } else if (length > MAX_VALUE_LENGTH) {
      return `[object ${length} chars]`;
    }
  }

  return value;
}

export function sanitizeContext(
  context: Record<string, unknown>,
): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(context)) {
    result[key] = sanitizeValue(key, value);
  }
  return result;
}

export function sanitizeUrl(rawUrl: string): string {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return truncate(rawUrl, MAX_VALUE_LENGTH);
  }

  const query = [...url.searchParams.entries()].map(([key, value]) => {
    if (SENSITIVE_KEY.test(key)) return `${key}=${REDACTED}`;
    if (value.length > MAX_QUERY_VALUE_LENGTH) {
      return `${key}=[${value.length} chars]`;
    }
    return `${key}=${value}`;
  });

  return `${url.origin}${url.pathname}${query.length ? `?${query.join('&')}` : ''}`;
}

export function toExcerpt(body: unknown): string | undefined {
  if (body === null || body === undefined || body === '') return undefined;
  if (Buffer.isBuffer(body)) return `[binary ${body.length} bytes]`;
  const text = typeof body === 'string' ? body : JSON.stringify(body);
  return truncate(text.replace(/\s+/g, ' ').trim(), RESPONSE_EXCERPT_LENGTH);
}

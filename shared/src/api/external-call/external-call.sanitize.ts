// Keeps logged context small and secret-free. Call sites pick what to log,
// these limits are the safety net for when they pass something too big.

const SENSITIVE_KEY =
  /secret|token|password|passwd|authorization|api[-_]?key|credential/i;

// geometry gets big fast and is never useful in a log line
const GEOMETRY_KEY = /^(geometry|geom|geojson|coordinates|wkt|rings|paths)$/i;

const MAX_STRING_LENGTH = 200;
const MAX_ARRAY_ITEMS = 10;
const MAX_DEPTH = 3;
const MAX_QUERY_VALUE_LENGTH = 100;

export const RESPONSE_EXCERPT_LENGTH = 500;

export const REDACTED = '[redacted]';

function truncate(value: string, max: number): string {
  return value.length > max
    ? `${value.slice(0, max)}…[+${value.length - max} chars]`
    : value;
}

function byteSize(value: unknown): number {
  try {
    return Buffer.byteLength(JSON.stringify(value) ?? '');
  } catch {
    return 0;
  }
}

function sanitizeValue(value: unknown, depth: number): unknown {
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') return truncate(value, MAX_STRING_LENGTH);
  if (typeof value !== 'object') return value;

  if (Buffer.isBuffer(value) || ArrayBuffer.isView(value)) {
    return `[binary ${value.byteLength} bytes]`;
  }
  if (value instanceof ArrayBuffer) {
    return `[binary ${value.byteLength} bytes]`;
  }

  if (Array.isArray(value)) {
    if (value.length > MAX_ARRAY_ITEMS) return `[array of ${value.length}]`;
    return value.map((item) => sanitizeValue(item, depth + 1));
  }

  if (depth >= MAX_DEPTH) return '[object]';

  const result: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value)) {
    if (SENSITIVE_KEY.test(key)) {
      result[key] = REDACTED;
    } else if (GEOMETRY_KEY.test(key) && item !== null && item !== undefined) {
      result[key] = `[omitted ${byteSize(item)} bytes]`;
    } else {
      result[key] = sanitizeValue(item, depth + 1);
    }
  }
  return result;
}

export function sanitizeContext(
  context: Record<string, unknown>,
): Record<string, unknown> {
  return sanitizeValue(context, 0) as Record<string, unknown>;
}

/**
 * Drops credentials from the URL, redacts sensitive query params and shortens
 * long ones (ArcGIS puts whole geometries and ID lists in the query string).
 */
export function sanitizeUrl(rawUrl: string): string {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return truncate(rawUrl, MAX_STRING_LENGTH);
  }

  // built by hand so the log shows decoded, readable values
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

  let text: string;
  if (typeof body === 'string') {
    text = body;
  } else if (Buffer.isBuffer(body) || ArrayBuffer.isView(body)) {
    return `[binary ${body.byteLength} bytes]`;
  } else {
    try {
      text = JSON.stringify(body);
    } catch {
      return undefined;
    }
  }

  return truncate(text.replace(/\s+/g, ' ').trim(), RESPONSE_EXCERPT_LENGTH);
}

const SENSITIVE_KEYS = new Set([
  'password',
  'token',
  'access_token',
  'apikey',
  'authorization',
  'cookie',
  'secret',
  'email',
]);

function sanitizeValue(value: unknown, depth = 0): unknown {
  if (depth > 4) return '[RedactedDepth]';
  if (value === null || value === undefined) return value;
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeValue(item, depth + 1));
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEYS.has(key.toLowerCase())) {
        out[key] = '[REDACTED]';
      } else {
        out[key] = sanitizeValue(val, depth + 1);
      }
    }
    return out;
  }
  return String(value);
}

export const logger = {
  info(event: string, context?: Record<string, unknown>): void {
    const payload = context ? sanitizeValue(context) : undefined;
    console.info(JSON.stringify({ level: 'info', event, ...(payload ? { context: payload } : {}) }));
  },
  warn(event: string, context?: Record<string, unknown>): void {
    const payload = context ? sanitizeValue(context) : undefined;
    console.warn(JSON.stringify({ level: 'warn', event, ...(payload ? { context: payload } : {}) }));
  },
  error(event: string, context?: Record<string, unknown>): void {
    const payload = context ? sanitizeValue(context) : undefined;
    console.error(JSON.stringify({ level: 'error', event, ...(payload ? { context: payload } : {}) }));
  },
};

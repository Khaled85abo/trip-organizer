import { pino } from 'pino';

/**
 * Structured logs with redaction of tokens and health data
 * (docs/08-privacy-and-security.md#infrastructure).
 */
export const redactPaths = [
  'authorization',
  'cookie',
  'token',
  'pin',
  'profileSnapshot',
  'allergies',
  'emergencyContact',
  'phone',
  'access_token',
  'accessToken',
  'sessionToken',
  '*.authorization',
  '*.cookie',
  '*.token',
  '*.pin',
  '*.profileSnapshot',
  '*.allergies',
  '*.emergencyContact',
  '*.phone',
  '*.access_token',
  '*.accessToken',
  '*.sessionToken',
  'req.headers.authorization',
  'req.headers.cookie',
  'req.headers["x-parse-session-token"]',
  'req.headers["x-parse-master-key"]',
];

export function createLogger(level: string) {
  return pino({ level, redact: { paths: redactPaths, censor: '[redacted]' } });
}

export type Logger = ReturnType<typeof createLogger>;

import { pino, type Logger } from 'pino';

import type { LogLevel } from './config/env.js';

export type { Logger };

/**
 * Structured logging. Development gets human-readable output, every other
 * environment gets newline-delimited JSON with secret redaction.
 */

const redactPaths = [
  'req.headers.authorization',
  'req.headers.cookie',
  'res.headers["set-cookie"]',
  '*.password',
  '*.passwordHash',
  '*.secret',
  '*.token',
];

export interface LoggerOptions {
  readonly level: LogLevel;
  readonly environment: 'development' | 'test' | 'production';
  readonly name?: string;
}

export function createLogger(options: LoggerOptions): Logger {
  const base = { app: options.name ?? 'wild-node-starter' };

  if (options.environment === 'development') {
    return pino({
      level: options.level,
      base,
      redact: { paths: redactPaths, censor: '[redacted]' },
      transport: {
        target: 'pino-pretty',
        options: { colorize: true, translateTime: 'SYS:HH:MM:ss.l', ignore: 'pid,hostname' },
      },
    });
  }

  if (options.environment === 'test' && options.level !== 'silent') {
    return pino({ level: 'silent', base });
  }

  return pino({
    level: options.level,
    base,
    redact: { paths: redactPaths, censor: '[redacted]' },
  });
}

import { randomBytes } from 'node:crypto';

import { z } from 'zod';

/**
 * The only module that reads process.env. Everything else consumes the typed
 * AppConfig object.
 */

export const databaseDialects = ['sqlite', 'postgres', 'mysql', 'mariadb'] as const;
export type DatabaseDialect = (typeof databaseDialects)[number];

export const logLevels = [
  'fatal',
  'error',
  'warn',
  'info',
  'debug',
  'trace',
  'silent',
] as const;
export type LogLevel = (typeof logLevels)[number];

export const authModes = ['allow-all', 'session'] as const;
export type AuthMode = (typeof authModes)[number];

export const cspModes = ['off', 'report-only', 'enforce'] as const;
export type CspMode = (typeof cspModes)[number];

function parseTrustProxy(value: string): boolean | number | string {
  if (value === '' || value === 'false') return false;
  if (value === 'true') return true;
  if (/^\d+$/.test(value)) return Number(value);
  return value;
}

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    HOST: z.string().min(1).default('127.0.0.1'),
    PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    LOG_LEVEL: z.enum(logLevels).default('info'),
    AUTH_MODE: z.enum(authModes).default('allow-all'),
    SESSION_TTL_HOURS: z.coerce.number().int().min(1).max(720).default(12),
    VIEWS_DIR: z.string().min(1).default('./views'),
    DATABASE_DIALECT: z.enum(databaseDialects).default('sqlite'),
    DATABASE_URL: z.string().min(1).optional(),
    SQLITE_PATH: z.string().min(1).default('./data/app.sqlite'),
    CORS_ORIGINS: z.string().default(''),
    TRUST_PROXY: z.string().default('false'),
    REQUEST_TIMEOUT_MS: z.coerce.number().int().min(1000).max(120000).default(30000),
    RATE_LIMIT_MAX: z.coerce.number().int().min(1).max(100000).default(600),
    RATE_LIMIT_WINDOW_MS: z.coerce.number().int().min(1000).max(3600000).default(60000),
    LOGIN_RATE_LIMIT_MAX: z.coerce.number().int().min(1).max(1000).default(10),
    LOGIN_RATE_LIMIT_WINDOW_MS: z.coerce.number().int().min(1000).max(86400000).default(900000),
    CSP_MODE: z.enum(cspModes).default('enforce'),
    CSRF_SECRET: z.string().min(32).optional(),
    METRICS_TOKEN: z.string().min(16).optional(),
    AUDIT_SECRET: z.string().min(32).optional(),
  })
  .superRefine((env, ctx) => {
    if (env.DATABASE_DIALECT !== 'sqlite' && !env.DATABASE_URL) {
      ctx.addIssue({
        code: 'custom',
        path: ['DATABASE_URL'],
        message: `DATABASE_URL is required when DATABASE_DIALECT is "${env.DATABASE_DIALECT}"`,
      });
    }
    if (env.NODE_ENV === 'production' && env.AUTH_MODE === 'session' && !env.CSRF_SECRET) {
      ctx.addIssue({
        code: 'custom',
        path: ['CSRF_SECRET'],
        message: 'CSRF_SECRET (>= 32 characters) is required in production with AUTH_MODE=session',
      });
    }
  });

export interface DatabaseConfig {
  readonly dialect: DatabaseDialect;
  readonly url: string | undefined;
  readonly sqlitePath: string;
}

export interface AppConfig {
  readonly environment: 'development' | 'test' | 'production';
  readonly host: string;
  readonly port: number;
  readonly logLevel: LogLevel;
  readonly authMode: AuthMode;
  readonly sessionTtlHours: number;
  readonly viewsDir: string;
  readonly database: DatabaseConfig;
  readonly corsOrigins: readonly string[];
  readonly trustProxy: boolean | number | string;
  readonly requestTimeoutMs: number;
  readonly rateLimitMax: number;
  readonly rateLimitWindowMs: number;
  readonly loginRateLimitMax: number;
  readonly loginRateLimitWindowMs: number;
  readonly cspMode: CspMode;
  readonly csrfSecret: string;
  readonly metricsToken: string | undefined;
  readonly auditSecret: string;
}

export class ConfigError extends Error {
  override readonly name = 'ConfigError';
}

function loadEnvFile(): void {
  if (typeof process.loadEnvFile !== 'function') return;
  try {
    process.loadEnvFile('.env');
  } catch {
    // No .env file present; environment variables alone are fine.
  }
}

export function loadConfig(source: NodeJS.ProcessEnv = process.env): AppConfig {
  if (source === process.env) loadEnvFile();

  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`)
      .join('\n');
    throw new ConfigError(`Invalid environment configuration:\n${details}`);
  }

  const env = parsed.data;
  return Object.freeze({
    environment: env.NODE_ENV,
    host: env.HOST,
    port: env.PORT,
    logLevel: env.LOG_LEVEL,
    authMode: env.AUTH_MODE,
    sessionTtlHours: env.SESSION_TTL_HOURS,
    viewsDir: env.VIEWS_DIR,
    database: Object.freeze({
      dialect: env.DATABASE_DIALECT,
      url: env.DATABASE_URL,
      sqlitePath: env.SQLITE_PATH,
    }),
    corsOrigins: Object.freeze(
      env.CORS_ORIGINS.split(',')
        .map((origin) => origin.trim())
        .filter((origin) => origin.length > 0),
    ),
    trustProxy: parseTrustProxy(env.TRUST_PROXY),
    requestTimeoutMs: env.REQUEST_TIMEOUT_MS,
    rateLimitMax: env.RATE_LIMIT_MAX,
    rateLimitWindowMs: env.RATE_LIMIT_WINDOW_MS,
    loginRateLimitMax: env.LOGIN_RATE_LIMIT_MAX,
    loginRateLimitWindowMs: env.LOGIN_RATE_LIMIT_WINDOW_MS,
    cspMode: env.CSP_MODE,
    csrfSecret: env.CSRF_SECRET ?? randomBytes(32).toString('hex'),
    metricsToken: env.METRICS_TOKEN,
    auditSecret: env.AUDIT_SECRET ?? env.CSRF_SECRET ?? randomBytes(32).toString('hex'),
  });
}

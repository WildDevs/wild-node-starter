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
  })
  .superRefine((env, ctx) => {
    if (env.DATABASE_DIALECT !== 'sqlite' && !env.DATABASE_URL) {
      ctx.addIssue({
        code: 'custom',
        path: ['DATABASE_URL'],
        message: `DATABASE_URL is required when DATABASE_DIALECT is "${env.DATABASE_DIALECT}"`,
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
  });
}

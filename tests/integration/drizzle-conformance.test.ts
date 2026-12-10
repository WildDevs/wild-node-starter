import { DrizzleDatabase } from '../../src/adapters/db/drizzle/index.js';
import { loadConfig } from '../../src/core/config/env.js';
import { createLogger } from '../../src/core/logger.js';
import {
  runDatabaseConformance,
  type ConformanceDatabase,
} from '../conformance/database.js';

/**
 * Drizzle adapter against the shared conformance suite (in-memory SQLite).
 */

async function createDrizzleTestDatabase(): Promise<ConformanceDatabase> {
  const config = loadConfig({
    NODE_ENV: 'test',
    HOST: '127.0.0.1',
    PORT: '3000',
    LOG_LEVEL: 'silent',
    AUTH_MODE: 'allow-all',
    SESSION_TTL_HOURS: '12',
    VIEWS_DIR: './views',
    DATABASE_DIALECT: 'sqlite',
    SQLITE_PATH: ':memory:',
    CORS_ORIGINS: '',
  });
  const logger = createLogger({ level: 'silent', environment: 'test' });
  const db = new DrizzleDatabase({ config: config.database, logger, environment: 'test' });
  await db.connect();
  return { db, cleanup: () => db.close() };
}

runDatabaseConformance('drizzle/sqlite', createDrizzleTestDatabase);

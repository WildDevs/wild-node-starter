import { loadConfig } from '../../src/core/config/env.js';
import { createLogger } from '../../src/core/logger.js';
import { TypeOrmDatabase } from '../../src/adapters/db/typeorm/index.js';
import {
  runDatabaseConformance,
  type ConformanceDatabase,
} from '../conformance/database.js';

/**
 * TypeORM adapter against the shared conformance suite (in-memory SQLite).
 */

async function createTypeOrmTestDatabase(): Promise<ConformanceDatabase> {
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
  const db = new TypeOrmDatabase({ config: config.database, logger, environment: 'test' });
  await db.connect();
  return { db, cleanup: () => db.close() };
}

runDatabaseConformance('typeorm/sqlite', createTypeOrmTestDatabase);

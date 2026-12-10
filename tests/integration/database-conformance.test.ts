import { SequelizeDatabase } from '../../src/adapters/db/sequelize/index.js';
import { loadConfig } from '../../src/core/config/env.js';
import { createLogger } from '../../src/core/logger.js';
import {
  runDatabaseConformance,
  type ConformanceDatabase,
} from '../conformance/database.js';

/**
 * Runs the shared database conformance suite against the Sequelize adapter on
 * an in-memory SQLite database. Future adapters (Kysely, Drizzle, Prisma,
 * TypeORM) add one file like this and must not change the suite.
 */

async function createSequelizeDatabase(): Promise<ConformanceDatabase> {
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
  const db = new SequelizeDatabase({ config: config.database, logger, environment: 'test' });
  await db.connect();
  return { db, cleanup: () => db.close() };
}

runDatabaseConformance('sequelize/sqlite', createSequelizeDatabase);

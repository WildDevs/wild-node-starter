import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { uuidv7 } from 'uuidv7';

import { PrismaDatabase } from '../../src/adapters/db/prisma/index.js';
import { loadConfig } from '../../src/core/config/env.js';
import { createLogger } from '../../src/core/logger.js';
import {
  runDatabaseConformance,
  type ConformanceDatabase,
} from '../conformance/database.js';

/**
 * Prisma adapter against the shared conformance suite (temporary SQLite file,
 * because Prisma does not support in-memory URLs).
 */

async function createPrismaTestDatabase(): Promise<ConformanceDatabase> {
  const sqlitePath = join(tmpdir(), `starter-prisma-${uuidv7()}.db`);
  const config = loadConfig({
    NODE_ENV: 'test',
    HOST: '127.0.0.1',
    PORT: '3000',
    LOG_LEVEL: 'silent',
    AUTH_MODE: 'allow-all',
    SESSION_TTL_HOURS: '12',
    VIEWS_DIR: './views',
    DATABASE_DIALECT: 'sqlite',
    SQLITE_PATH: sqlitePath,
    CORS_ORIGINS: '',
  });
  const logger = createLogger({ level: 'silent', environment: 'test' });
  const db = new PrismaDatabase({ config: config.database, logger, environment: 'test' });
  await db.connect();
  return {
    db,
    cleanup: async () => {
      await db.close();
      await rm(sqlitePath, { force: true });
    },
  };
}

runDatabaseConformance('prisma/sqlite', createPrismaTestDatabase);

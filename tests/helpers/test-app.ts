import { SequelizeUsersRepository } from '../../src/adapters/db/sequelize/repositories/users.js';
import { SequelizeDatabase } from '../../src/adapters/db/sequelize/index.js';
import { createApp } from '../../src/compose.js';
import { loadConfig, type AppConfig } from '../../src/core/config/env.js';
import { createLogger } from '../../src/core/logger.js';
import type { HttpServer } from '../../src/core/ports/http.js';

export interface TestApp {
  readonly config: AppConfig;
  readonly db: SequelizeDatabase;
  readonly server: HttpServer;
  readonly users: SequelizeUsersRepository;
}

/**
 * Builds an isolated in-memory SQLite application: connect, migrate, compose.
 */
export async function createTestApp(): Promise<TestApp> {
  const config = loadConfig({
    NODE_ENV: 'test',
    HOST: '127.0.0.1',
    PORT: '3000',
    LOG_LEVEL: 'silent',
    DATABASE_DIALECT: 'sqlite',
    SQLITE_PATH: ':memory:',
    CORS_ORIGINS: '',
  });

  const logger = createLogger({ level: 'silent', environment: 'test' });
  const db = new SequelizeDatabase({ config: config.database, logger });
  await db.connect();
  await db.migrate();

  const users = new SequelizeUsersRepository(db.userModel);
  const app = createApp({ config, logger, db, users });

  return { config, db, server: app.server, users };
}

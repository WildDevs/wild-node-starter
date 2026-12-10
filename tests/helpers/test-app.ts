import { SequelizeDatabase } from '../../src/adapters/db/sequelize/index.js';
import { SequelizeAuthRepository } from '../../src/adapters/db/sequelize/repositories/auth.js';
import { SequelizeUsersRepository } from '../../src/adapters/db/sequelize/repositories/users.js';
import { createSessionAuth } from '../../src/adapters/auth/session/index.js';
import type { ActiveView } from '../../src/adapters/view/active.js';
import { Argon2PasswordHasher } from '../../src/adapters/crypto/argon2-hasher.js';
import { createApp } from '../../src/compose.js';
import { createAllowAllAuth, type AuthPort } from '../../src/core/auth.js';
import { loadConfig, type AppConfig } from '../../src/core/config/env.js';
import { createLogger } from '../../src/core/logger.js';
import type { HttpServer } from '../../src/core/ports/http.js';
import { createAuthService, type AuthService } from '../../src/features/auth/service.js';

export interface TestApp {
  readonly config: AppConfig;
  readonly db: SequelizeDatabase;
  readonly server: HttpServer;
  readonly users: SequelizeUsersRepository;
  readonly authRepository: SequelizeAuthRepository;
  readonly authService: AuthService | undefined;
  readonly hasher: Argon2PasswordHasher;
}

export interface TestAppOptions {
  readonly authMode?: 'allow-all' | 'session';
  readonly view?: ActiveView;
}

/**
 * Builds an isolated in-memory SQLite application: connect, migrate, compose.
 */
export async function createTestApp(options: TestAppOptions = {}): Promise<TestApp> {
  const authMode = options.authMode ?? 'allow-all';
  const config = loadConfig({
    NODE_ENV: 'test',
    HOST: '127.0.0.1',
    PORT: '3000',
    LOG_LEVEL: 'silent',
    AUTH_MODE: authMode,
    SESSION_TTL_HOURS: '12',
    DATABASE_DIALECT: 'sqlite',
    SQLITE_PATH: ':memory:',
    CORS_ORIGINS: '',
  });

  const logger = createLogger({ level: 'silent', environment: 'test' });
  const db = new SequelizeDatabase({ config: config.database, logger, environment: 'test' });
  await db.connect();
  await db.migrate();

  const users = new SequelizeUsersRepository(db.userModel);
  const authRepository = new SequelizeAuthRepository({
    userModel: db.userModel,
    roleModel: db.roleModel,
    permissionModel: db.permissionModel,
    sessionModel: db.sessionModel,
    queryInterface: db.queryInterface,
  });
  const hasher = new Argon2PasswordHasher();

  let auth: AuthPort;
  let authService: AuthService | undefined;
  if (authMode === 'session') {
    authService = createAuthService({
      repository: authRepository,
      hasher,
      sessionTtlHours: config.sessionTtlHours,
    });
    auth = createSessionAuth({ service: authService });
  } else {
    auth = createAllowAllAuth({ logger, environment: 'test' });
  }

  const app = createApp({
    config,
    logger,
    db,
    users,
    auth,
    authService,
    ...(options.view === undefined ? {} : { view: options.view }),
  });

  return { config, db, server: app.server, users, authRepository, authService, hasher };
}

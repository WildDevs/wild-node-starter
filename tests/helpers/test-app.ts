import { createSessionAuth } from '../../src/adapters/auth/session/index.js';
import { createActiveDatabase } from '../../src/adapters/db/active.js';
import type { ActiveView } from '../../src/adapters/view/active.js';
import { Argon2PasswordHasher } from '../../src/adapters/crypto/argon2-hasher.js';
import { createApp } from '../../src/compose.js';
import { createAllowAllAuth, type AuthPort } from '../../src/core/auth.js';
import { loadConfig, type AppConfig } from '../../src/core/config/env.js';
import { createLogger } from '../../src/core/logger.js';
import type { DatabasePort } from '../../src/core/ports/db.js';
import type { AuditRepository } from '../../src/core/ports/audit.js';
import type { RbacRepository } from '../../src/core/ports/rbac.js';
import type { HttpServer } from '../../src/core/ports/http.js';
import type { AuthRepository } from '../../src/features/auth/auth.repository.js';
import { createAuthService, type AuthService } from '../../src/features/auth/service.js';
import { createAuditService } from '../../src/features/audit/service.js';
import type { UsersRepository } from '../../src/features/users/users.repository.js';

export interface TestApp {
  readonly config: AppConfig;
  readonly db: DatabasePort;
  readonly server: HttpServer;
  readonly users: UsersRepository;
  readonly authRepository: AuthRepository;
  readonly authService: AuthService | undefined;
  readonly auditRepository: AuditRepository | undefined;
  readonly rbacRepository: RbacRepository | undefined;
  readonly hasher: Argon2PasswordHasher;
}

export interface TestAppOptions {
  readonly authMode?: 'allow-all' | 'session';
  readonly view?: ActiveView;
  readonly env?: Readonly<Record<string, string>>;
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
    ...options.env,
  });

  const logger = createLogger({ level: 'silent', environment: 'test' });
  const {
    db,
    users,
    auth: authRepository,
    audit: auditRepository,
    rbac: rbacRepository,
  } = await createActiveDatabase({
    config: config.database,
    logger,
    environment: 'test',
  });
  await db.migrate();

  const audit = auditRepository === undefined
    ? undefined
    : createAuditService({ repository: auditRepository, secret: config.auditSecret, logger });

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
    ...(audit === undefined ? {} : { audit }),
    ...(rbacRepository === undefined ? {} : { rbac: rbacRepository }),
    ...(options.view === undefined ? {} : { view: options.view }),
  });

  return {
    config,
    db,
    server: app.server,
    users,
    authRepository,
    authService,
    auditRepository,
    rbacRepository,
    hasher,
  };
}

import { createSessionAuth } from './adapters/auth/session/index.js';
import { Argon2PasswordHasher } from './adapters/crypto/argon2-hasher.js';
import { createActiveViewEngine } from './adapters/view/active.js';
import { SequelizeDatabase } from './adapters/db/sequelize/index.js';
import { SequelizeAuthRepository } from './adapters/db/sequelize/repositories/auth.js';
import { SequelizeUsersRepository } from './adapters/db/sequelize/repositories/users.js';
import { createApp } from './compose.js';
import { createAllowAllAuth, type AuthPort } from './core/auth.js';
import { ConfigError, loadConfig } from './core/config/env.js';
import { createLogger } from './core/logger.js';
import { createAuthService, type AuthService } from './features/auth/service.js';

/**
 * Process entry point: config, logger, database, auth wiring, composition,
 * lifecycle.
 */

async function main(): Promise<void> {
  const config = loadConfig();
  const logger = createLogger({ level: config.logLevel, environment: config.environment });

  const db = new SequelizeDatabase({
    config: config.database,
    logger,
    environment: config.environment,
  });
  await db.connect();

  const users = new SequelizeUsersRepository(db.userModel);

  const authRepository = new SequelizeAuthRepository({
    userModel: db.userModel,
    roleModel: db.roleModel,
    permissionModel: db.permissionModel,
    sessionModel: db.sessionModel,
    queryInterface: db.queryInterface,
  });

  let auth: AuthPort;
  let authService: AuthService | undefined;
  if (config.authMode === 'session') {
    authService = createAuthService({
      repository: authRepository,
      hasher: new Argon2PasswordHasher(),
      sessionTtlHours: config.sessionTtlHours,
    });
    auth = createSessionAuth({ service: authService });
  } else {
    auth = createAllowAllAuth({ logger, environment: config.environment });
  }

  const view = createActiveViewEngine({ viewsDir: config.viewsDir });
  const app = createApp({ config, logger, db, users, auth, authService, view });
  await app.server.start();

  logger.info(
    {
      address: app.server.address,
      dialect: config.database.dialect,
      env: config.environment,
      auth: config.authMode,
    },
    'server started',
  );

  let shuttingDown = false;
  const shutdown = async (signal: NodeJS.Signals): Promise<void> => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info({ signal }, 'shutting down');
    try {
      await app.server.stop();
      await db.close();
      process.exit(0);
    } catch (error) {
      logger.error({ err: error }, 'shutdown failed');
      process.exit(1);
    }
  };

  process.once('SIGTERM', () => void shutdown('SIGTERM'));
  process.once('SIGINT', () => void shutdown('SIGINT'));
}

main().catch((error: unknown) => {
  if (error instanceof ConfigError) {
    console.error(error.message);
  } else {
    console.error('failed to start server', error);
  }
  process.exit(1);
});

import { createSessionAuth } from './adapters/auth/session/index.js';
import { Argon2PasswordHasher } from './adapters/crypto/argon2-hasher.js';
import { createActiveDatabase } from './adapters/db/active.js';
import { createActiveViewEngine } from './adapters/view/active.js';
import { createApp } from './compose.js';
import { createAllowAllAuth, type AuthPort } from './core/auth.js';
import { ConfigError, loadConfig } from './core/config/env.js';
import { createLogger } from './core/logger.js';
import { createAuthService, type AuthService } from './features/auth/service.js';
import { createAuditService } from './features/audit/service.js';

/**
 * Process entry point: config, logger, database, auth wiring, composition,
 * lifecycle.
 */

async function main(): Promise<void> {
  const config = loadConfig();
  const logger = createLogger({ level: config.logLevel, environment: config.environment });

  const { db, users, auth: authRepository, audit: auditRepository, rbac: rbacRepository } =
    await createActiveDatabase({
    config: config.database,
    logger,
    environment: config.environment,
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
  const audit = auditRepository === undefined
    ? undefined
    : createAuditService({ repository: auditRepository, secret: config.auditSecret, logger });
  const app = createApp({
    config,
    logger,
    db,
    users,
    auth,
    authService,
    view,
    ...(audit === undefined ? {} : { audit }),
    ...(rbacRepository === undefined ? {} : { rbac: rbacRepository }),
  });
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

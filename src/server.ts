import { SequelizeUsersRepository } from './adapters/db/sequelize/repositories/users.js';
import { SequelizeDatabase } from './adapters/db/sequelize/index.js';
import { createApp } from './compose.js';
import { ConfigError, loadConfig } from './core/config/env.js';
import { createLogger } from './core/logger.js';

/**
 * Process entry point: config, logger, database, composition, lifecycle.
 */

async function main(): Promise<void> {
  const config = loadConfig();
  const logger = createLogger({ level: config.logLevel, environment: config.environment });

  const db = new SequelizeDatabase({ config: config.database, logger });
  await db.connect();

  const users = new SequelizeUsersRepository(db.userModel);
  const app = createApp({ config, logger, db, users });
  await app.server.start();

  logger.info(
    { address: app.server.address, dialect: config.database.dialect, env: config.environment },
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

import { createActiveDatabase } from '../adapters/db/active.js';
import { loadConfig } from '../core/config/env.js';
import { createLogger } from '../core/logger.js';

/**
 * Administrative process: apply seeders. Idempotent; safe to run on every
 * deploy.
 */

const config = loadConfig();
const logger = createLogger({ level: config.logLevel, environment: config.environment });
const { db } = await createActiveDatabase({
  config: config.database,
  logger,
  environment: config.environment,
});

try {
  const result = await db.seed();
  logger.info({ applied: result.applied, dialect: config.database.dialect }, 'seeders applied');
} finally {
  await db.close();
}

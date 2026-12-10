import { createActiveDatabase } from '../adapters/db/active.js';
import { loadConfig } from '../core/config/env.js';
import { createLogger } from '../core/logger.js';

/**
 * Administrative process: apply migrations. Run separately from the server
 * (12-factor admin process), for example `npm run db:migrate`.
 */

const config = loadConfig();
const logger = createLogger({ level: config.logLevel, environment: config.environment });
const { db } = await createActiveDatabase({
  config: config.database,
  logger,
  environment: config.environment,
});

try {
  const result = await db.migrate();
  logger.info({ applied: result.applied, dialect: config.database.dialect }, 'migrations applied');
} finally {
  await db.close();
}

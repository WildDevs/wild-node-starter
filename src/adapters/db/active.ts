import type { DatabaseConfig } from '../../core/config/env.js';
import type { Logger } from '../../core/logger.js';
import type { DatabasePort } from '../../core/ports/db.js';
import type { AuthRepository } from '../../features/auth/auth.repository.js';
import type { UsersRepository } from '../../features/users/users.repository.js';
import { SequelizeDatabase } from './sequelize/index.js';
import { SequelizeAuthRepository } from './sequelize/repositories/auth.js';
import { SequelizeUsersRepository } from './sequelize/repositories/users.js';

/**
 * Composition seam for the database layer. scripts/mount.mjs rewrites this
 * file when a profile selects another database adapter. The bundle keeps the
 * port, the feature repositories and the connection lifecycle together.
 */

export interface DatabaseBundle {
  readonly db: DatabasePort;
  readonly users: UsersRepository;
  readonly auth: AuthRepository;
}

export interface ActiveDatabaseOptions {
  readonly config: DatabaseConfig;
  readonly logger: Logger;
  readonly environment: 'development' | 'test' | 'production';
}

export async function createActiveDatabase(
  options: ActiveDatabaseOptions,
): Promise<DatabaseBundle> {
  const db = new SequelizeDatabase({
    config: options.config,
    logger: options.logger,
    environment: options.environment,
  });
  await db.connect();

  const users = new SequelizeUsersRepository(db.userModel);
  const auth = new SequelizeAuthRepository({
    userModel: db.userModel,
    roleModel: db.roleModel,
    permissionModel: db.permissionModel,
    sessionModel: db.sessionModel,
    queryInterface: db.queryInterface,
  });

  return { db, users, auth };
}

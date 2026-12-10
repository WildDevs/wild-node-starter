import { Sequelize } from 'sequelize';
import { SequelizeStorage, Umzug } from 'umzug';

import type { Logger } from 'pino';

import type { DatabaseConfig } from '../../../core/config/env.js';
import type {
  DatabaseDialect,
  DatabasePort,
  MigrationSummary,
  TransactionScope,
} from '../../../core/ports/db.js';
import {
  associateRbacModels,
  defineRbacModels,
  type PermissionModel,
  type RoleModel,
  type SessionModel,
} from './models/rbac.js';
import { defineUserModel, type UserModelStatic } from './models/user.js';
import { defineAuditModel, type AuditEventModel } from './models/audit.js';
import { migrations } from './migrations/index.js';
import type { MigrationContext } from './migrations/types.js';
import { seeders } from './seeders/index.js';
import type { QueryInterface } from 'sequelize';

/**
 * Sequelize implementation of the DatabasePort. Owns the connection, the
 * model registration, migrations, seeders and transactions.
 */

export interface SequelizeDatabaseOptions {
  readonly config: DatabaseConfig;
  readonly logger: Logger;
  readonly environment?: 'development' | 'test' | 'production';
}

export class SequelizeDatabase implements DatabasePort {
  readonly dialect: DatabaseDialect;
  private readonly sequelize: Sequelize;
  private readonly logger: Logger;
  private readonly environment: 'development' | 'test' | 'production';
  private userModelInstance: UserModelStatic | undefined;
  private roleModelInstance: RoleModel | undefined;
  private permissionModelInstance: PermissionModel | undefined;
  private sessionModelInstance: SessionModel | undefined;
  private auditModelInstance: AuditEventModel | undefined;

  constructor(options: SequelizeDatabaseOptions) {
    this.dialect = options.config.dialect;
    this.logger = options.logger;
    this.environment = options.environment ?? 'development';

    const logging = (message: string): void => {
      this.logger.debug({ sql: message }, 'sequelize');
    };

    if (options.config.dialect === 'sqlite') {
      this.sequelize = new Sequelize({
        dialect: 'sqlite',
        storage: options.config.sqlitePath,
        logging,
      });
    } else {
      const url = options.config.url;
      if (url === undefined) {
        throw new Error('DATABASE_URL is required for non-sqlite dialects');
      }
      this.sequelize = new Sequelize(url, { dialect: options.config.dialect, logging });
    }
  }

  /** Model access for repositories; throws before connect(). */
  get userModel(): UserModelStatic {
    if (this.userModelInstance === undefined) {
      throw new Error('database is not connected');
    }
    return this.userModelInstance;
  }

  get roleModel(): RoleModel {
    if (this.roleModelInstance === undefined) {
      throw new Error('database is not connected');
    }
    return this.roleModelInstance;
  }

  get permissionModel(): PermissionModel {
    if (this.permissionModelInstance === undefined) {
      throw new Error('database is not connected');
    }
    return this.permissionModelInstance;
  }

  get sessionModel(): SessionModel {
    if (this.sessionModelInstance === undefined) {
      throw new Error('database is not connected');
    }
    return this.sessionModelInstance;
  }

  get queryInterface(): QueryInterface {
    return this.sequelize.getQueryInterface();
  }

  get auditModel(): AuditEventModel {
    if (this.auditModelInstance === undefined) {
      throw new Error('database is not connected');
    }
    return this.auditModelInstance;
  }

  get native(): Sequelize {
    return this.sequelize;
  }

  async connect(): Promise<void> {
    await this.sequelize.authenticate();
    if (this.dialect === 'sqlite') {
      await this.sequelize.query('PRAGMA journal_mode = WAL');
      await this.sequelize.query('PRAGMA busy_timeout = 5000');
      await this.sequelize.query('PRAGMA foreign_keys = ON');
    }
    this.userModelInstance = defineUserModel(this.sequelize);
    const rbac = defineRbacModels(this.sequelize);
    associateRbacModels(this.userModelInstance, rbac);
    this.roleModelInstance = rbac.role;
    this.permissionModelInstance = rbac.permission;
    this.sessionModelInstance = rbac.session;
    this.auditModelInstance = defineAuditModel(this.sequelize);
  }

  async close(): Promise<void> {
    await this.sequelize.close();
  }

  async migrate(): Promise<MigrationSummary> {
    return this.runRegistry(migrations);
  }

  async seed(): Promise<MigrationSummary> {
    return this.runRegistry(seeders);
  }

  async ping(): Promise<void> {
    await this.sequelize.query('SELECT 1');
  }

  async transaction<T>(work: (scope: TransactionScope) => Promise<T>): Promise<T> {
    return this.sequelize.transaction(async (transaction) =>
      work(Object.freeze({ native: transaction })),
    );
  }

  private async runRegistry(registry: Readonly<Record<string, { up(args: { context: MigrationContext }): Promise<void>; down(args: { context: MigrationContext }): Promise<void> }>>): Promise<MigrationSummary> {
    const context: MigrationContext = {
      queryInterface: this.sequelize.getQueryInterface(),
      sequelize: this.sequelize,
      environment: this.environment,
    };

    const umzug = new Umzug<MigrationContext>({
      migrations: Object.entries(registry).map(([name, migration]) => ({
        name,
        up: (args) => migration.up(args),
        down: (args) => migration.down(args),
      })),
      context,
      storage: new SequelizeStorage({ sequelize: this.sequelize }),
      logger: undefined,
    });

    const executed = await umzug.up();
    return { applied: executed.map((entry) => entry.name) };
  }
}

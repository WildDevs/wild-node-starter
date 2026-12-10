import BetterSqlite3 from 'better-sqlite3';
import argon2 from 'argon2';
import {
  Kysely,
  MysqlDialect,
  PostgresDialect,
  SqliteDialect,
  sql,
} from 'kysely';
import { Migrator, type Migration, type MigrationProvider } from 'kysely/migration';
import { createPool } from 'mysql2';
import { Pool } from 'pg';
import { uuidv7 } from 'uuidv7';

import type { Logger } from 'pino';

import type { DatabaseConfig, DatabaseDialect } from '../../../core/config/env.js';
import type {
  DatabasePort,
  MigrationSummary,
  TransactionScope,
} from '../../../core/ports/db.js';
import { migrationProvider, type StarterKysely } from './migrations.js';

/**
 * Kysely implementation of the DatabasePort. One adapter class covers all
 * four dialects; migrations and seeders run through Kysely's Migrator with
 * separate bookkeeping tables.
 */

const SEEDERS_TABLE = 'kysely_seeder';
const SEEDERS_LOCK = 'kysely_seeder_lock';

function demoUsersSeeder(): Migration {
  return {
    async up(db: StarterKysely): Promise<void> {
      const now = new Date().toISOString();
      await sql`
        insert into users (id, email, name, created_at, updated_at)
        values
          (${uuidv7()}, 'demo@example.com', 'Demo User', ${now}, ${now}),
          (${uuidv7()}, 'ada@example.com', 'Ada Lovelace', ${now}, ${now})
      `.execute(db);
    },
    async down(db: StarterKysely): Promise<void> {
      await sql`delete from users where email in ('demo@example.com', 'ada@example.com')`.execute(db);
    },
  };
}

const RBAC_PERMISSIONS = [
  ['users:read', 'List and read users'],
  ['users:write', 'Create and modify users'],
  ['roles:manage', 'Manage roles and permissions'],
  ['audit:read', 'Read the audit trail'],
] as const;

const RBAC_ROLES = [
  ['admin', 'Full access'],
  ['member', 'Read-only access to users'],
] as const;

const ROLE_GRANTS: Readonly<Record<string, readonly string[]>> = {
  admin: ['users:read', 'users:write', 'roles:manage', 'audit:read'],
  member: ['users:read'],
};

function rbacBaselineSeeder(environment: 'development' | 'test' | 'production'): Migration {
  return {
    async up(db: StarterKysely): Promise<void> {
      const now = new Date().toISOString();
      for (const [code, description] of RBAC_PERMISSIONS) {
        await sql`insert into permissions (id, code, description) values (${uuidv7()}, ${code}, ${description})`.execute(db);
      }
      for (const [name, description] of RBAC_ROLES) {
        await sql`insert into roles (id, name, description) values (${uuidv7()}, ${name}, ${description})`.execute(db);
      }
      const roles = await db.selectFrom('roles').select(['id', 'name']).execute();
      const permissions = await db.selectFrom('permissions').select(['id', 'code']).execute();
      const roleId = new Map(roles.map((row) => [row.name, row.id]));
      const permissionId = new Map(permissions.map((row) => [row.code, row.id]));

      for (const [roleName, codes] of Object.entries(ROLE_GRANTS)) {
        const role = roleId.get(roleName);
        if (role === undefined) continue;
        for (const code of codes) {
          const permission = permissionId.get(code);
          if (permission === undefined) continue;
          await sql`insert into role_permissions (role_id, permission_id) values (${role}, ${permission})`.execute(db);
        }
      }

      if (environment === 'production') return;
      const adminRole = roleId.get('admin');
      if (adminRole === undefined) return;
      const adminId = uuidv7();
      const passwordHash = await argon2.hash('admin-dev-password', { type: argon2.argon2id });
      await sql`
        insert into users (id, email, name, password_hash, created_at, updated_at)
        values (${adminId}, 'admin@example.com', 'Admin User', ${passwordHash}, ${now}, ${now})
      `.execute(db);
      await sql`insert into user_roles (user_id, role_id) values (${adminId}, ${adminRole})`.execute(db);
    },
    async down(db: StarterKysely): Promise<void> {
      await sql`delete from users where email = 'admin@example.com'`.execute(db);
      await sql`delete from roles where name in ('admin', 'member')`.execute(db);
      await sql`delete from permissions where code in ('users:read', 'users:write', 'roles:manage', 'audit:read')`.execute(db);
    },
  };
}

function seederProvider(environment: 'development' | 'test' | 'production'): MigrationProvider {
  return {
    getMigrations(): Promise<Record<string, Migration>> {
      return Promise.resolve({
        '001-demo-users': demoUsersSeeder(),
        '002-rbac-baseline': rbacBaselineSeeder(environment),
      });
    },
  };
}

export interface KyselyDatabaseOptions {
  readonly config: DatabaseConfig;
  readonly logger: Logger;
  readonly environment?: 'development' | 'test' | 'production';
}

function createKysely(dialect: DatabaseDialect, config: DatabaseConfig): StarterKysely {
  if (dialect === 'sqlite') {
    const sqlite = new BetterSqlite3(config.sqlitePath);
    sqlite.pragma('journal_mode = WAL');
    sqlite.pragma('foreign_keys = ON');
    return new Kysely({ dialect: new SqliteDialect({ database: sqlite }) });
  }
  const url = config.url;
  if (url === undefined) throw new Error('DATABASE_URL is required for non-sqlite dialects');
  if (dialect === 'postgres') {
    return new Kysely({ dialect: new PostgresDialect({ pool: new Pool({ connectionString: url }) }) });
  }
  if (dialect === 'mysql') {
    return new Kysely({ dialect: new MysqlDialect({ pool: createPool(url) }) });
  }
  // Kysely 0.29 dropped the built-in MariaDB dialect; mariadb is documented
  // as unsupported by this adapter until a driver integration lands.
  throw new Error('kysely adapter: dialect "mariadb" is not supported yet (sqlite, postgres, mysql)');
}

export class KyselyDatabase implements DatabasePort {
  readonly dialect: DatabaseDialect;
  private readonly config: DatabaseConfig;
  private readonly logger: Logger;
  private readonly environment: 'development' | 'test' | 'production';
  private db: StarterKysely | undefined;

  constructor(options: KyselyDatabaseOptions) {
    this.dialect = options.config.dialect;
    this.config = options.config;
    this.logger = options.logger;
    this.environment = options.environment ?? 'development';
  }

  get native(): StarterKysely {
    if (this.db === undefined) throw new Error('database is not connected');
    return this.db;
  }

  async connect(): Promise<void> {
    this.db = createKysely(this.dialect, this.config);
    await sql`select 1`.execute(this.db);
    this.logger.debug({ dialect: this.dialect }, 'kysely connected');
  }

  async close(): Promise<void> {
    await this.db?.destroy();
    this.db = undefined;
  }

  async ping(): Promise<void> {
    await sql`select 1`.execute(this.native);
  }

  async migrate(): Promise<MigrationSummary> {
    return this.run('migration', new Migrator({ db: this.native, provider: migrationProvider(this.dialect) }));
  }

  async seed(): Promise<MigrationSummary> {
    return this.run(
      'seeder',
      new Migrator({
        db: this.native,
        provider: seederProvider(this.environment),
        migrationTableName: SEEDERS_TABLE,
        migrationLockTableName: SEEDERS_LOCK,
      }),
    );
  }

  async transaction<T>(work: (scope: TransactionScope) => Promise<T>): Promise<T> {
    return this.native.transaction().execute(async (trx) => work(Object.freeze({ native: trx })));
  }

  private async run(kind: 'migration' | 'seeder', migrator: InstanceType<typeof Migrator>): Promise<MigrationSummary> {
    const { error, results } = await migrator.migrateToLatest();
    if (error !== undefined) {
      this.logger.error({ err: error, kind }, `${kind} failed`);
      throw error instanceof Error ? error : new Error(`kysely ${kind} failed`);
    }
    return {
      applied: (results ?? []).map((entry: { migrationName: string }) => entry.migrationName),
    };
  }
}

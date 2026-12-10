import BetterSqlite3 from 'better-sqlite3';
import argon2 from 'argon2';
import { sql, type SQL } from 'drizzle-orm';
import { drizzle as drizzleSqlite } from 'drizzle-orm/better-sqlite3';
import { drizzle as drizzlePg } from 'drizzle-orm/node-postgres';
import { drizzle as drizzleMysql } from 'drizzle-orm/mysql2';
import { createPool } from 'mysql2';
import { Pool } from 'pg';
import type { Logger } from 'pino';
import { uuidv7 } from 'uuidv7';

import type { DatabaseConfig, DatabaseDialect } from '../../../core/config/env.js';
import type {
  DatabasePort,
  MigrationSummary,
  TransactionScope,
} from '../../../core/ports/db.js';
import {
  createAuditTable,
  createRbacTables,
  createUsersTable,
  dropAuditTable,
  dropRbacTables,
  dropUsersTable,
} from '../ddl.js';
import type { QueryExecutor } from './executor.js';

/**
 * Drizzle adapter. Queries use drizzle's SQL builder and the official
 * drivers (better-sqlite3, node-postgres, mysql2); migrations and seeders
 * share the DDL module with the other non-Sequelize adapters and keep their
 * own bookkeeping tables. MariaDB uses the mysql2 driver path.
 */

const MIGRATIONS_TABLE = '_drizzle_migrations';
const SEEDERS_TABLE = '_drizzle_seeders';

interface Step {
  readonly name: string;
  readonly up: readonly string[];
  readonly down: readonly string[];
}

function migrationSteps(dialect: DatabaseDialect): Step[] {
  return [
    { name: '001-create-users', up: createUsersTable(dialect), down: dropUsersTable() },
    { name: '002-rbac', up: createRbacTables(dialect), down: dropRbacTables() },
    { name: '003-audit', up: createAuditTable(dialect), down: dropAuditTable() },
  ];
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

async function seedDemoUsers(executor: QueryExecutor): Promise<void> {
  const now = new Date().toISOString();
  await executor.run(sql`insert into users (id, email, name, created_at, updated_at) values (${uuidv7()}, 'demo@example.com', 'Demo User', ${now}, ${now})`);
  await executor.run(sql`insert into users (id, email, name, created_at, updated_at) values (${uuidv7()}, 'ada@example.com', 'Ada Lovelace', ${now}, ${now})`);
}

async function seedRbacBaseline(
  executor: QueryExecutor,
  environment: 'development' | 'test' | 'production',
): Promise<void> {
  const now = new Date().toISOString();
  for (const [code, description] of RBAC_PERMISSIONS) {
    await executor.run(sql`insert into permissions (id, code, description) values (${uuidv7()}, ${code}, ${description})`);
  }
  for (const [name, description] of RBAC_ROLES) {
    await executor.run(sql`insert into roles (id, name, description) values (${uuidv7()}, ${name}, ${description})`);
  }
  const roles = await executor.rows<{ id: string; name: string }>(sql`select id, name from roles`);
  const permissions = await executor.rows<{ id: string; code: string }>(sql`select id, code from permissions`);
  const roleId = new Map(roles.map((row) => [row.name, row.id]));
  const permissionId = new Map(permissions.map((row) => [row.code, row.id]));

  for (const [roleName, codes] of Object.entries(ROLE_GRANTS)) {
    const role = roleId.get(roleName);
    if (role === undefined) continue;
    for (const code of codes) {
      const permission = permissionId.get(code);
      if (permission === undefined) continue;
      await executor.run(sql`insert into role_permissions (role_id, permission_id) values (${role}, ${permission})`);
    }
  }

  if (environment === 'production') return;
  const adminRole = roleId.get('admin');
  if (adminRole === undefined) return;
  const adminId = uuidv7();
  const passwordHash = await argon2.hash('admin-dev-password', { type: argon2.argon2id });
  await executor.run(sql`insert into users (id, email, name, password_hash, created_at, updated_at) values (${adminId}, 'admin@example.com', 'Admin User', ${passwordHash}, ${now}, ${now})`);
  await executor.run(sql`insert into user_roles (user_id, role_id) values (${adminId}, ${adminRole})`);
}

export interface DrizzleDatabaseOptions {
  readonly config: DatabaseConfig;
  readonly logger: Logger;
  readonly environment?: 'development' | 'test' | 'production';
}

interface SqliteHandle {
  readonly executor: QueryExecutor;
  readonly closeAll: () => Promise<void>;
}

function sqliteExecutor(database: BetterSqlite3.Database): QueryExecutor {
  const db = drizzleSqlite(database);
  const executor: QueryExecutor = {
    async run(query: SQL) {
      await Promise.resolve(db.run(query));
    },
    async rows<T>(query: SQL) {
      return await Promise.resolve(db.all(query) as unknown as T[]);
    },
    async transaction(work) {
      database.exec('begin');
      try {
        const result = await work(executor);
        database.exec('commit');
        return result;
      } catch (error) {
        database.exec('rollback');
        throw error;
      }
    },
  };
  return executor;
}

export class DrizzleDatabase implements DatabasePort {
  readonly dialect: DatabaseDialect;
  private readonly config: DatabaseConfig;
  private readonly logger: Logger;
  private readonly environment: 'development' | 'test' | 'production';
  private handle: SqliteHandle | undefined;

  constructor(options: DrizzleDatabaseOptions) {
    this.dialect = options.config.dialect;
    this.config = options.config;
    this.logger = options.logger;
    this.environment = options.environment ?? 'development';
  }

  get executor(): QueryExecutor {
    if (this.handle === undefined) throw new Error('database is not connected');
    return this.handle.executor;
  }

  async connect(): Promise<void> {
    if (this.dialect === 'sqlite') {
      const database = new BetterSqlite3(this.config.sqlitePath);
      database.pragma('journal_mode = WAL');
      database.pragma('foreign_keys = ON');
      this.handle = {
        executor: sqliteExecutor(database),
        closeAll: () => {
          database.close();
          return Promise.resolve();
        },
      };
    } else {
      const url = this.config.url;
      if (url === undefined) throw new Error('DATABASE_URL is required for non-sqlite dialects');
      if (this.dialect === 'postgres') {
        const pool = new Pool({ connectionString: url });
        const db = drizzlePg(pool);
        this.handle = {
          executor: pgExecutorAdapter(db),
          closeAll: async () => {
            await pool.end();
          },
        };
      } else {
        const pool = createPool(url);
        const db = drizzleMysql(pool);
        this.handle = {
          executor: mysqlExecutorAdapter(db),
          closeAll: async () => {
            await Promise.resolve(pool.end());
          },
        };
      }
    }
    await this.executor.rows(sql`select 1`);
  }

  async close(): Promise<void> {
    await this.handle?.closeAll();
    this.handle = undefined;
  }

  async ping(): Promise<void> {
    await this.executor.rows(sql`select 1`);
  }

  async migrate(): Promise<MigrationSummary> {
    return this.applySteps(MIGRATIONS_TABLE, migrationSteps(this.dialect));
  }

  async seed(): Promise<MigrationSummary> {
    const steps: Step[] = [
      {
        name: '001-demo-users',
        up: [],
        down: ["delete from users where email in ('demo@example.com', 'ada@example.com')"],
      },
      { name: '002-rbac-baseline', up: [], down: [] },
    ];
    await this.ensureRegistry(SEEDERS_TABLE);
    const applied = await this.appliedNames(SEEDERS_TABLE);
    const newlyApplied: string[] = [];
    for (const step of steps) {
      if (applied.has(step.name)) continue;
      await this.executor.transaction(async (executor) => {
        if (step.name === '001-demo-users') await seedDemoUsers(executor);
        if (step.name === '002-rbac-baseline') await seedRbacBaseline(executor, this.environment);
        await executor.run(sql.raw(`insert into ${SEEDERS_TABLE} (name, applied_at) values ('${step.name.replace(/'/g, "''")}', '${new Date().toISOString()}')`));
      });
      newlyApplied.push(step.name);
    }
    return { applied: newlyApplied };
  }

  async transaction<T>(work: (scope: TransactionScope) => Promise<T>): Promise<T> {
    return this.executor.transaction(async (executor) => work(Object.freeze({ native: executor })));
  }

  private async ensureRegistry(table: string): Promise<void> {
    await this.executor.run(
      sql.raw(`create table if not exists ${table} (name varchar(128) not null primary key, applied_at varchar(32) not null)`),
    );
  }

  private async appliedNames(table: string): Promise<Set<string>> {
    const rows = await this.executor.rows<{ name: string }>(sql.raw(`select name from ${table}`));
    return new Set(rows.map((row) => row.name));
  }

  private async applySteps(table: string, steps: Step[]): Promise<MigrationSummary> {
    await this.ensureRegistry(table);
    const applied = await this.appliedNames(table);
    const newlyApplied: string[] = [];
    for (const step of steps) {
      if (applied.has(step.name)) continue;
      await this.executor.transaction(async (executor) => {
        for (const statement of step.up) await executor.run(sql.raw(statement));
        await executor.run(sql.raw(`insert into ${table} (name, applied_at) values ('${step.name.replace(/'/g, "''")}', '${new Date().toISOString()}')`));
      });
      newlyApplied.push(step.name);
    }
    return { applied: newlyApplied };
  }
}

function pgExecutorAdapter(db: unknown): QueryExecutor {
  const candidate = db as {
    execute(query: unknown): Promise<{ rows: unknown[] }>;
    transaction<T>(work: (tx: unknown) => Promise<T>): Promise<T>;
  };
  return createPgExecutor(candidate, true);
}

function createPgExecutor(
  db: { execute(query: unknown): Promise<{ rows: unknown[] }>; transaction<T>(work: (tx: unknown) => Promise<T>): Promise<T> },
  transactional: boolean,
): QueryExecutor {
  return {
    async run(query: SQL) {
      await db.execute(query);
    },
    async rows<T>(query: SQL) {
      const result = await db.execute(query);
      return result.rows as T[];
    },
    async transaction(work) {
      if (!transactional) throw new Error('nested transactions are not supported');
      return db.transaction(async (tx) => work(createPgExecutor(tx as typeof db, false)));
    },
  };
}

function mysqlExecutorAdapter(db: unknown): QueryExecutor {
  const candidate = db as {
    execute(query: unknown): Promise<[unknown, unknown]>;
    transaction<T>(work: (tx: unknown) => Promise<T>): Promise<T>;
  };
  return createMysqlExecutor(candidate, true);
}

function createMysqlExecutor(
  db: {
    execute(query: unknown): Promise<[unknown, unknown]>;
    transaction<T>(work: (tx: unknown) => Promise<T>): Promise<T>;
  },
  transactional: boolean,
): QueryExecutor {
  return {
    async run(query: SQL) {
      await db.execute(query);
    },
    async rows<T>(query: SQL) {
      const [result] = await db.execute(query);
      return result as T[];
    },
    async transaction(work) {
      if (!transactional) throw new Error('nested transactions are not supported');
      return db.transaction(async (tx) => work(createMysqlExecutor(tx as typeof db, false)));
    },
  };
}

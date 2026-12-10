import 'reflect-metadata';

import argon2 from 'argon2';
import type { Logger } from 'pino';
import { DataSource, type DataSourceOptions, type EntityManager } from 'typeorm';
import { uuidv7 } from 'uuidv7';

import type { DatabaseConfig, DatabaseDialect } from '../../../core/config/env.js';
import type {
  DatabasePort,
  MigrationSummary,
  TransactionScope,
} from '../../../core/ports/db.js';
import { createRbacTables, createUsersTable, createAuditTable } from '../ddl.js';
import { Permission, Role, RolePermission, Session, User, UserRole } from './entities.js';
import { AuditEvent } from './entities/audit.js';

/**
 * TypeORM adapter. Uses the shared ISO-string DDL (timestamps stay strings
 * on every dialect), explicit-column entities without decorator metadata,
 * and TypeORM's DataSource/EntityManager for transactions.
 */

const MIGRATIONS_TABLE = '_typeorm_migrations';
const SEEDERS_TABLE = '_typeorm_seeders';

interface Step {
  readonly name: string;
  readonly up: readonly string[];
}

function migrationSteps(dialect: DatabaseDialect): Step[] {
  return [
    { name: '001-create-users', up: createUsersTable(dialect) },
    { name: '002-rbac', up: createRbacTables(dialect) },
    { name: '003-audit', up: createAuditTable(dialect) },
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

const ENTITIES = [User, Role, Permission, UserRole, RolePermission, Session, AuditEvent];

function dataSourceOptions(config: DatabaseConfig): DataSourceOptions {
  if (config.dialect === 'sqlite') {
    return { type: 'better-sqlite3', database: config.sqlitePath, entities: ENTITIES };
  }
  const url = config.url;
  if (url === undefined) throw new Error('DATABASE_URL is required for non-sqlite dialects');
  if (config.dialect === 'postgres') {
    return { type: 'postgres', url, entities: ENTITIES };
  }
  if (config.dialect === 'mariadb') {
    return { type: 'mariadb', url, entities: ENTITIES };
  }
  return { type: 'mysql', url, entities: ENTITIES };
}

export interface TypeOrmDatabaseOptions {
  readonly config: DatabaseConfig;
  readonly logger: Logger;
  readonly environment?: 'development' | 'test' | 'production';
}

export class TypeOrmDatabase implements DatabasePort {
  readonly dialect: DatabaseDialect;
  private readonly config: DatabaseConfig;
  private readonly logger: Logger;
  private readonly environment: 'development' | 'test' | 'production';
  private source: DataSource | undefined;

  constructor(options: TypeOrmDatabaseOptions) {
    this.dialect = options.config.dialect;
    this.config = options.config;
    this.logger = options.logger;
    this.environment = options.environment ?? 'development';
  }

  get dataSource(): DataSource {
    if (this.source === undefined) throw new Error('database is not connected');
    return this.source;
  }

  async connect(): Promise<void> {
    const source = new DataSource(dataSourceOptions(this.config));
    await source.initialize();
    this.source = source;
    await source.query('select 1');
  }

  async close(): Promise<void> {
    await this.source?.destroy();
    this.source = undefined;
  }

  async ping(): Promise<void> {
    await this.dataSource.query('select 1');
  }

  async migrate(): Promise<MigrationSummary> {
    return this.applySteps(MIGRATIONS_TABLE, migrationSteps(this.dialect));
  }

  async seed(): Promise<MigrationSummary> {
    const steps: Step[] = [
      { name: '001-demo-users', up: [] },
      { name: '002-rbac-baseline', up: [] },
    ];
    await this.ensureRegistry(SEEDERS_TABLE);
    const applied = await this.appliedNames(SEEDERS_TABLE);
    const newlyApplied: string[] = [];
    for (const step of steps) {
      if (applied.has(step.name)) continue;
      await this.dataSource.transaction(async (manager) => {
        if (step.name === '001-demo-users') await this.seedDemoUsers(manager);
        if (step.name === '002-rbac-baseline') await this.seedRbacBaseline(manager);
        await this.record(manager, SEEDERS_TABLE, step.name);
      });
      newlyApplied.push(step.name);
    }
    return { applied: newlyApplied };
  }

  async transaction<T>(work: (scope: TransactionScope) => Promise<T>): Promise<T> {
    return this.dataSource.transaction(async (manager) => work(Object.freeze({ native: manager })));
  }

  private async seedDemoUsers(manager: EntityManager): Promise<void> {
    const now = new Date().toISOString();
    const users = manager.getRepository(User);
    await users.save({
      id: uuidv7(),
      email: 'demo@example.com',
      name: 'Demo User',
      passwordHash: null,
      createdAt: now,
      updatedAt: now,
    });
    await users.save({
      id: uuidv7(),
      email: 'ada@example.com',
      name: 'Ada Lovelace',
      passwordHash: null,
      createdAt: now,
      updatedAt: now,
    });
  }

  private async seedRbacBaseline(manager: EntityManager): Promise<void> {
    const permissionRepo = manager.getRepository(Permission);
    const roleRepo = manager.getRepository(Role);
    for (const [code, description] of RBAC_PERMISSIONS) {
      await permissionRepo.save({ id: uuidv7(), code, description });
    }
    for (const [name, description] of RBAC_ROLES) {
      await roleRepo.save({ id: uuidv7(), name, description });
    }
    const roles = await roleRepo.find();
    const permissions = await permissionRepo.find();
    const roleId = new Map(roles.map((row) => [row.name, row.id]));
    const permissionId = new Map(permissions.map((row) => [row.code, row.id]));
    const grants = manager.getRepository(RolePermission);
    for (const [roleName, codes] of Object.entries(ROLE_GRANTS)) {
      const role = roleId.get(roleName);
      if (role === undefined) continue;
      for (const code of codes) {
        const permission = permissionId.get(code);
        if (permission === undefined) continue;
        await grants.save({ roleId: role, permissionId: permission });
      }
    }

    if (this.environment === 'production') return;
    const adminRole = roleId.get('admin');
    if (adminRole === undefined) return;
    const now = new Date().toISOString();
    const adminId = uuidv7();
    const passwordHash = await argon2.hash('admin-dev-password', { type: argon2.argon2id });
    await manager.getRepository(User).save({
      id: adminId,
      email: 'admin@example.com',
      name: 'Admin User',
      passwordHash,
      createdAt: now,
      updatedAt: now,
    });
    await manager.getRepository(UserRole).save({ userId: adminId, roleId: adminRole });
  }

  private async ensureRegistry(table: string): Promise<void> {
    await this.dataSource.query(
      `create table if not exists ${table} (name varchar(128) not null primary key, applied_at varchar(32) not null)`,
    );
  }

  private async appliedNames(table: string): Promise<Set<string>> {
    const rows = await this.dataSource.query<{ name: string }[]>(`select name from ${table}`);
    return new Set(rows.map((row) => row.name));
  }

  private async record(manager: EntityManager, table: string, name: string): Promise<void> {
    await manager
      .createQueryBuilder()
      .insert()
      .into(table)
      .values({ name, applied_at: new Date().toISOString() })
      .execute();
  }

  private async applySteps(table: string, steps: Step[]): Promise<MigrationSummary> {
    await this.ensureRegistry(table);
    const applied = await this.appliedNames(table);
    const newlyApplied: string[] = [];
    for (const step of steps) {
      if (applied.has(step.name)) continue;
      await this.dataSource.transaction(async (manager) => {
        for (const statement of step.up) await manager.query(statement);
        await this.record(manager, table, step.name);
      });
      newlyApplied.push(step.name);
    }
    return { applied: newlyApplied };
  }
}

import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import argon2 from 'argon2';
import { PrismaClient } from '@prisma/client';
import type { Logger } from 'pino';
import { uuidv7 } from 'uuidv7';

import type { DatabaseConfig, DatabaseDialect } from '../../../core/config/env.js';
import type {
  DatabasePort,
  MigrationSummary,
  TransactionScope,
} from '../../../core/ports/db.js';
import { createRbacTables, createUsersTable, registryTable, createAuditTable } from './ddl.js';

/**
 * Prisma adapter. Prisma Client handles the app queries; migrations and
 * seeders run through raw DDL and keep bookkeeping in _starter_migrations /
 * _starter_seeders. The client URL is passed programmatically so SQLite can
 * use SQLITE_PATH while Postgres/MySQL keep DATABASE_URL.
 */

const MIGRATIONS_TABLE = '_starter_migrations';
const SEEDERS_TABLE = '_starter_seeders';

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

function databaseUrl(config: DatabaseConfig, sqlitePath: string): string {
  if (config.dialect === 'sqlite') return `file:${sqlitePath}`;
  if (config.url === undefined) throw new Error('DATABASE_URL is required for non-sqlite dialects');
  return config.url;
}

export interface PrismaDatabaseOptions {
  readonly config: DatabaseConfig;
  readonly logger: Logger;
  readonly environment?: 'development' | 'test' | 'production';
}

export class PrismaDatabase implements DatabasePort {
  readonly dialect: DatabaseDialect;
  private readonly config: DatabaseConfig;
  private readonly logger: Logger;
  private readonly environment: 'development' | 'test' | 'production';
  private prisma: PrismaClient | undefined;
  private sqliteFile: string | undefined;
  private tempFile = false;

  constructor(options: PrismaDatabaseOptions) {
    this.dialect = options.config.dialect;
    this.config = options.config;
    this.logger = options.logger;
    this.environment = options.environment ?? 'development';
  }

  get client(): PrismaClient {
    if (this.prisma === undefined) throw new Error('database is not connected');
    return this.prisma;
  }

  async connect(): Promise<void> {
    this.sqliteFile =
      this.config.dialect === 'sqlite' && this.config.sqlitePath === ':memory:'
        ? join(tmpdir(), `wild-node-starter-${uuidv7()}.db`)
        : this.config.sqlitePath;
    this.tempFile = this.config.dialect === 'sqlite' && this.config.sqlitePath === ':memory:';
    const client = new PrismaClient({
      datasourceUrl: databaseUrl(
        this.config,
        this.sqliteFile ?? this.config.sqlitePath,
      ),
    });
    await client.$connect();
    await client.$queryRawUnsafe('select 1');
    this.prisma = client;
  }

  async close(): Promise<void> {
    await this.prisma?.$disconnect();
    this.prisma = undefined;
    if (this.tempFile && this.sqliteFile !== undefined) {
      await rm(this.sqliteFile, { force: true });
    }
  }

  async ping(): Promise<void> {
    await this.client.$queryRawUnsafe('select 1');
  }

  async migrate(): Promise<MigrationSummary> {
    const prisma = this.client;
    await prisma.$executeRawUnsafe(registryTable(MIGRATIONS_TABLE));
    const rows = await prisma.$queryRawUnsafe<{ name: string }[]>(
      `select name from ${MIGRATIONS_TABLE}`,
    );
    const applied = new Set(rows.map((row) => row.name));
    const newlyApplied: string[] = [];
    for (const step of migrationSteps(this.dialect)) {
      if (applied.has(step.name)) continue;
      await prisma.$transaction(async (tx) => {
        for (const statement of step.up) await tx.$executeRawUnsafe(statement);
        await tx.$executeRawUnsafe(
          `insert into ${MIGRATIONS_TABLE} (name, applied_at) values ('${step.name}', '${new Date().toISOString()}')`,
        );
      });
      newlyApplied.push(step.name);
    }
    return { applied: newlyApplied };
  }

  async seed(): Promise<MigrationSummary> {
    const prisma = this.client;
    await prisma.$executeRawUnsafe(registryTable(SEEDERS_TABLE));
    const rows = await prisma.$queryRawUnsafe<{ name: string }[]>(
      `select name from ${SEEDERS_TABLE}`,
    );
    const applied = new Set(rows.map((row) => row.name));
    const newlyApplied: string[] = [];

    if (!applied.has('001-demo-users')) {
      await prisma.$transaction(async (tx) => {
        await tx.user.create({
          data: { id: uuidv7(), email: 'demo@example.com', name: 'Demo User' },
        });
        await tx.user.create({
          data: { id: uuidv7(), email: 'ada@example.com', name: 'Ada Lovelace' },
        });
        await tx.$executeRawUnsafe(
          `insert into ${SEEDERS_TABLE} (name, applied_at) values ('001-demo-users', '${new Date().toISOString()}')`,
        );
      });
      newlyApplied.push('001-demo-users');
    }

    if (!applied.has('002-rbac-baseline')) {
      const passwordHash =
        this.environment === 'production'
          ? null
          : await argon2.hash('admin-dev-password', { type: argon2.argon2id });
      await prisma.$transaction(async (tx) => {
        for (const [code, description] of RBAC_PERMISSIONS) {
          await tx.permission.create({ data: { id: uuidv7(), code, description } });
        }
        for (const [name, description] of RBAC_ROLES) {
          await tx.role.create({ data: { id: uuidv7(), name, description } });
        }
        const roles = await tx.role.findMany();
        const permissions = await tx.permission.findMany();
        const roleId = new Map(roles.map((row) => [row.name, row.id]));
        const permissionId = new Map(permissions.map((row) => [row.code, row.id]));
        for (const [roleName, codes] of Object.entries(ROLE_GRANTS)) {
          const role = roleId.get(roleName);
          if (role === undefined) continue;
          for (const code of codes) {
            const permission = permissionId.get(code);
            if (permission === undefined) continue;
            await tx.rolePermission.create({ data: { roleId: role, permissionId: permission } });
          }
        }
        const adminRole = roleId.get('admin');
        if (passwordHash !== null && adminRole !== undefined) {
          const adminId = uuidv7();
          await tx.user.create({
            data: {
              id: adminId,
              email: 'admin@example.com',
              name: 'Admin User',
              passwordHash,
            },
          });
          await tx.userRole.create({ data: { userId: adminId, roleId: adminRole } });
        }
        await tx.$executeRawUnsafe(
          `insert into ${SEEDERS_TABLE} (name, applied_at) values ('002-rbac-baseline', '${new Date().toISOString()}')`,
        );
      });
      newlyApplied.push('002-rbac-baseline');
    }

    return { applied: newlyApplied };
  }

  async transaction<T>(work: (scope: TransactionScope) => Promise<T>): Promise<T> {
    return this.client.$transaction(async (tx) => work(Object.freeze({ native: tx })));
  }
}

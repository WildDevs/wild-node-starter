import type { DatabaseDialect } from '../../core/config/env.js';

/**
 * Shared schema DDL for the non-Sequelize adapters (Kysely, Drizzle, Prisma
 * and TypeORM custom migrations). Statements are plain SQL strings with
 * per-dialect column types; values are stored as ISO-8601 UTC strings on
 * MySQL/MariaDB because DATETIME rejects the T/Z suffix.
 */

export interface SchemaTypes {
  readonly id: string;
  readonly timestamp: string;
}

export function schemaTypes(dialect: DatabaseDialect): SchemaTypes {
  if (dialect === 'postgres') {
    return { id: 'uuid', timestamp: 'timestamp' };
  }
  if (dialect === 'sqlite') {
    return { id: 'text', timestamp: 'text' };
  }
  return { id: 'char(36)', timestamp: 'varchar(32)' };
}

export function createUsersTable(dialect: DatabaseDialect): string[] {
  const t = schemaTypes(dialect);
  return [
    `create table users (
      id ${t.id} not null primary key,
      email varchar(254) not null unique,
      name varchar(120) not null,
      password_hash varchar(255),
      created_at ${t.timestamp} not null,
      updated_at ${t.timestamp} not null
    )`,
  ];
}

export function dropUsersTable(): string[] {
  return ['drop table users'];
}

export function createRbacTables(dialect: DatabaseDialect): string[] {
  const t = schemaTypes(dialect);
  return [
    `create table roles (
      id ${t.id} not null primary key,
      name varchar(64) not null unique,
      description varchar(255)
    )`,
    `create table permissions (
      id ${t.id} not null primary key,
      code varchar(64) not null unique,
      description varchar(255)
    )`,
    `create table user_roles (
      user_id ${t.id} not null references users(id) on delete cascade,
      role_id ${t.id} not null references roles(id) on delete cascade,
      primary key (user_id, role_id)
    )`,
    `create table role_permissions (
      role_id ${t.id} not null references roles(id) on delete cascade,
      permission_id ${t.id} not null references permissions(id) on delete cascade,
      primary key (role_id, permission_id)
    )`,
    `create table sessions (
      token_hash varchar(64) not null primary key,
      user_id ${t.id} not null references users(id) on delete cascade,
      expires_at ${t.timestamp} not null,
      created_at ${t.timestamp} not null
    )`,
    'create index sessions_expires_at on sessions (expires_at)',
    'create index user_roles_user_id on user_roles (user_id)',
  ];
}

export function dropRbacTables(): string[] {
  return [
    'drop table sessions',
    'drop table role_permissions',
    'drop table user_roles',
    'drop table permissions',
    'drop table roles',
  ];
}

export function createAuditTable(dialect: DatabaseDialect): string[] {
  const t = schemaTypes(dialect);
  return [
    `create table audit_events (
      id ${t.id} not null primary key,
      occurred_at ${t.timestamp} not null,
      actor_id ${t.id},
      actor_type varchar(16) not null,
      action varchar(64) not null,
      target_type varchar(64),
      target_id varchar(64),
      outcome varchar(16) not null,
      reason varchar(255),
      request_id varchar(64),
      ip varchar(64),
      user_agent varchar(255),
      metadata text,
      integrity_hash varchar(64) not null
    )`,
    'create index audit_events_occurred_at on audit_events (occurred_at)',
    'create index audit_events_actor_id on audit_events (actor_id)',
    'create index audit_events_action on audit_events (action)',
  ];
}

export function dropAuditTable(): string[] {
  return ['drop table audit_events'];
}

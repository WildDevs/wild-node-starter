import type { DatabaseDialect } from '../../../core/config/env.js';

/**
 * Prisma-specific DDL with driver-natural DateTime columns (timestamp on
 * Postgres, datetime on SQLite and MySQL/MariaDB). Prisma Client persists
 * and hydrates Date objects, so no ISO strings are involved here.
 */

function timestampType(dialect: DatabaseDialect): string {
  return dialect === 'postgres' ? 'timestamp' : 'datetime';
}

export function createUsersTable(dialect: DatabaseDialect): string[] {
  const ts = timestampType(dialect);
  return [
    `create table users (
      id varchar(36) not null primary key,
      email varchar(254) not null unique,
      name varchar(120) not null,
      password_hash varchar(255),
      created_at ${ts} not null,
      updated_at ${ts} not null
    )`,
  ];
}

export function createRbacTables(dialect: DatabaseDialect): string[] {
  const ts = timestampType(dialect);
  return [
    `create table roles (
      id varchar(36) not null primary key,
      name varchar(64) not null unique,
      description varchar(255)
    )`,
    `create table permissions (
      id varchar(36) not null primary key,
      code varchar(64) not null unique,
      description varchar(255)
    )`,
    `create table user_roles (
      user_id varchar(36) not null references users(id) on delete cascade,
      role_id varchar(36) not null references roles(id) on delete cascade,
      primary key (user_id, role_id)
    )`,
    `create table role_permissions (
      role_id varchar(36) not null references roles(id) on delete cascade,
      permission_id varchar(36) not null references permissions(id) on delete cascade,
      primary key (role_id, permission_id)
    )`,
    `create table sessions (
      token_hash varchar(64) not null primary key,
      user_id varchar(36) not null references users(id) on delete cascade,
      expires_at ${ts} not null,
      created_at ${ts} not null
    )`,
    'create index sessions_expires_at on sessions (expires_at)',
    'create index user_roles_user_id on user_roles (user_id)',
  ];
}

export function registryTable(table: string): string {
  return `create table if not exists ${table} (name varchar(128) not null primary key, applied_at varchar(32) not null)`;
}

export function createAuditTable(dialect: DatabaseDialect): string[] {
  const ts = timestampType(dialect);
  return [
    `create table audit_events (
      id varchar(36) not null primary key,
      occurred_at ${ts} not null,
      actor_id varchar(36),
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

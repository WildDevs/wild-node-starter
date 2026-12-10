import { sql, type Kysely } from 'kysely';
import type { Migration, MigrationProvider } from 'kysely/migration';

import type { DatabaseDialect } from '../../../core/config/env.js';

/**
 * Kysely schema for the starter tables. Migrations use raw parameterless DDL
 * with per-dialect column types so the same schema works on sqlite, postgres,
 * mysql and mariadb.
 */

export interface StarterDatabase {
  readonly users: {
    id: string;
    email: string;
    name: string;
    password_hash: string | null;
    created_at: string;
    updated_at: string;
  };
  readonly roles: { id: string; name: string; description: string | null };
  readonly permissions: { id: string; code: string; description: string | null };
  readonly sessions: {
    token_hash: string;
    user_id: string;
    expires_at: string;
    created_at: string;
  };
  readonly user_roles: { user_id: string; role_id: string };
  readonly role_permissions: { role_id: string; permission_id: string };
}

export type StarterKysely = Kysely<StarterDatabase>;

interface Types {
  readonly id: string;
  readonly timestamp: string;
  readonly sessionTimestamps: string;
}

function typesFor(dialect: DatabaseDialect): Types {
  if (dialect === 'postgres') {
    return { id: 'uuid', timestamp: 'timestamp', sessionTimestamps: 'timestamp' };
  }
  if (dialect === 'sqlite') {
    return { id: 'text', timestamp: 'text', sessionTimestamps: 'text' };
  }
  // MySQL/MariaDB DATETIME rejects ISO-8601 with T/Z; the adapter stores
  // ISO-8601 UTC strings in varchar so values stay identical across dialects.
  return { id: 'char(36)', timestamp: 'varchar(32)', sessionTimestamps: 'varchar(32)' };
}

function usersTable(dialect: DatabaseDialect): Migration {
  const t = typesFor(dialect);
  return {
    async up(db: StarterKysely): Promise<void> {
      await sql`
        create table users (
          id ${sql.raw(t.id)} not null primary key,
          email varchar(254) not null unique,
          name varchar(120) not null,
          password_hash varchar(255),
          created_at ${sql.raw(t.timestamp)} not null,
          updated_at ${sql.raw(t.timestamp)} not null
        )
      `.execute(db);
    },
    async down(db: StarterKysely): Promise<void> {
      await sql`drop table users`.execute(db);
    },
  };
}

function rbacTables(dialect: DatabaseDialect): Migration {
  const t = typesFor(dialect);
  return {
    async up(db: StarterKysely): Promise<void> {
      await sql`
        create table roles (
          id ${sql.raw(t.id)} not null primary key,
          name varchar(64) not null unique,
          description varchar(255)
        )
      `.execute(db);
      await sql`
        create table permissions (
          id ${sql.raw(t.id)} not null primary key,
          code varchar(64) not null unique,
          description varchar(255)
        )
      `.execute(db);
      await sql`
        create table user_roles (
          user_id ${sql.raw(t.id)} not null references users(id) on delete cascade,
          role_id ${sql.raw(t.id)} not null references roles(id) on delete cascade,
          primary key (user_id, role_id)
        )
      `.execute(db);
      await sql`
        create table role_permissions (
          role_id ${sql.raw(t.id)} not null references roles(id) on delete cascade,
          permission_id ${sql.raw(t.id)} not null references permissions(id) on delete cascade,
          primary key (role_id, permission_id)
        )
      `.execute(db);
      await sql`
        create table sessions (
          token_hash varchar(64) not null primary key,
          user_id ${sql.raw(t.id)} not null references users(id) on delete cascade,
          expires_at ${sql.raw(t.sessionTimestamps)} not null,
          created_at ${sql.raw(t.sessionTimestamps)} not null
        )
      `.execute(db);
      await sql`create index sessions_expires_at on sessions (expires_at)`.execute(db);
      await sql`create index user_roles_user_id on user_roles (user_id)`.execute(db);
    },
    async down(db: StarterKysely): Promise<void> {
      await sql`drop table sessions`.execute(db);
      await sql`drop table role_permissions`.execute(db);
      await sql`drop table user_roles`.execute(db);
      await sql`drop table permissions`.execute(db);
      await sql`drop table roles`.execute(db);
    },
  };
}

export function migrationProvider(dialect: DatabaseDialect): MigrationProvider {
  const migrations: Record<string, Migration> = {
    '001-create-users': usersTable(dialect),
    '002-rbac': rbacTables(dialect),
  };
  return {
    getMigrations(): Promise<Record<string, Migration>> {
      return Promise.resolve(migrations);
    },
  };
}

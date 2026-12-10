import BetterSqlite3 from 'better-sqlite3';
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

const seederProvider: MigrationProvider = {
  getMigrations(): Promise<Record<string, Migration>> {
    return Promise.resolve({ '001-demo-users': demoUsersSeeder() });
  },
};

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
  private db: StarterKysely | undefined;

  constructor(options: KyselyDatabaseOptions) {
    this.dialect = options.config.dialect;
    this.config = options.config;
    this.logger = options.logger;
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
        provider: seederProvider,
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

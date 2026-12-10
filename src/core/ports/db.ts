/**
 * Database port. Handles lifecycle, migrations, seeding and transactions.
 * Feature repositories live with their feature; the database adapter owns the
 * connection and the migration/seed machinery.
 */

export type DatabaseDialect = 'sqlite' | 'postgres' | 'mysql' | 'mariadb';

export interface TransactionScope {
  readonly native: unknown;
}

export interface MigrationSummary {
  readonly applied: readonly string[];
}

export interface DatabasePort {
  readonly dialect: DatabaseDialect;
  connect(): Promise<void>;
  close(): Promise<void>;
  migrate(): Promise<MigrationSummary>;
  seed(): Promise<MigrationSummary>;
  ping(): Promise<void>;
  transaction<T>(work: (scope: TransactionScope) => Promise<T>): Promise<T>;
}

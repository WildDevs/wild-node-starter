import type { QueryInterface, Sequelize } from 'sequelize';

/**
 * Migration contract. Migrations live in a typed registry (no globbing), so
 * the same set works from tsx during development and from dist/ in
 * production.
 */

export interface MigrationContext {
  readonly queryInterface: QueryInterface;
  readonly sequelize: Sequelize;
  /** Populated by the database adapter; seeders use it for dev-only data. */
  readonly environment: 'development' | 'test' | 'production';
}

export interface MigrationArgs {
  readonly context: MigrationContext;
}

export interface Migration {
  up(args: MigrationArgs): Promise<void>;
  down(args: MigrationArgs): Promise<void>;
}

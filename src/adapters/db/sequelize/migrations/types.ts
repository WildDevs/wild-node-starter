import type { QueryInterface, Sequelize } from 'sequelize';

/**
 * Migration contract. Migrations live in a typed registry (no globbing), so
 * the same set works from tsx during development and from dist/ in
 * production.
 */

export interface MigrationContext {
  readonly queryInterface: QueryInterface;
  readonly sequelize: Sequelize;
}

export interface MigrationArgs {
  readonly context: MigrationContext;
}

export interface Migration {
  up(args: MigrationArgs): Promise<void>;
  down(args: MigrationArgs): Promise<void>;
}

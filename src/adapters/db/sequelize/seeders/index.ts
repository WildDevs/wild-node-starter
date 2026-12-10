import { Op, QueryTypes } from 'sequelize';
import { uuidv7 } from 'uuidv7';

import type { MigrationArgs, Migration } from '../migrations/types.js';
import { migration as rbacBaseline } from './002-rbac-baseline.js';

/**
 * Seeders use the migration machinery (Umzug), so seeding runs once and is
 * recorded. Each seeder must be idempotent on its own as well.
 */

const demoUsers: Migration = {
  async up({ context }: MigrationArgs) {
    const rows = await context.sequelize.query<{ count: number }>(
      'SELECT COUNT(*) AS count FROM users',
      { type: QueryTypes.SELECT },
    );
    const count = Number(rows[0]?.count ?? 0);
    if (count > 0) return;

    const now = new Date();
    await context.queryInterface.bulkInsert('users', [
      {
        id: uuidv7(),
        email: 'demo@example.com',
        name: 'Demo User',
        created_at: now,
        updated_at: now,
      },
      {
        id: uuidv7(),
        email: 'ada@example.com',
        name: 'Ada Lovelace',
        created_at: now,
        updated_at: now,
      },
    ]);
  },

  async down({ context }: MigrationArgs) {
    await context.queryInterface.bulkDelete('users', {
      email: { [Op.in]: ['demo@example.com', 'ada@example.com'] },
    });
  },
};

export const seeders: Readonly<Record<string, Migration>> = {
  '001-demo-users': demoUsers,
  '002-rbac-baseline': rbacBaseline,
};

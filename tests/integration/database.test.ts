import { describe, expect, it } from 'vitest';

import { createTestApp } from '../helpers/test-app.js';

describe('database adapter', () => {
  it('applies migrations idempotently', async () => {
    const { db } = await createTestApp();
    try {
      const second = await db.migrate();
      expect(second.applied).toEqual([]);
    } finally {
      await db.close();
    }
  });

  it('seeds demo users once', async () => {
    const { db, users } = await createTestApp();
    try {
      const first = await db.seed();
      expect(first.applied).toEqual(['001-demo-users', '002-rbac-baseline']);

      const second = await db.seed();
      expect(second.applied).toEqual([]);

      const listed = await users.list({ limit: 10, offset: 0 });
      expect(listed.total).toBe(3);
      expect(listed.rows.map((user) => user.email).sort()).toEqual([
        'ada@example.com',
        'admin@example.com',
        'demo@example.com',
      ]);
    } finally {
      await db.close();
    }
  });

  it('commits and rolls back transactions', async () => {
    const { db } = await createTestApp();
    try {
      const committed = await db.transaction(() => Promise.resolve('done'));
      expect(committed).toBe('done');

      await expect(
        db.transaction(() => {
          throw new Error('rollback please');
        }),
      ).rejects.toThrow('rollback please');
    } finally {
      await db.close();
    }
  });
});

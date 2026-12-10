import { describe, expect, it } from 'vitest';

import type { DatabasePort } from '../../src/core/ports/db.js';

/**
 * Database conformance suite. Every DatabasePort adapter must pass this
 * suite unchanged: connect, ping, migrations (idempotent), seeders
 * (idempotent) and transaction semantics. Adapter-specific tests live next to
 * the adapter; this file defines the contract.
 */

export interface ConformanceDatabase {
  readonly db: DatabasePort;
  readonly cleanup: () => Promise<void>;
}

export function runDatabaseConformance(
  label: string,
  create: () => Promise<ConformanceDatabase>,
): void {
  describe(`database conformance: ${label}`, () => {
    it('connects and answers ping', async () => {
      const { db, cleanup } = await create();
      try {
        await expect(db.ping()).resolves.toBeUndefined();
      } finally {
        await cleanup();
      }
    });

    it('applies migrations once and reports them', async () => {
      const { db, cleanup } = await create();
      try {
        const first = await db.migrate();
        expect(first.applied.length).toBeGreaterThan(0);
        expect(new Set(first.applied).size).toBe(first.applied.length);

        const second = await db.migrate();
        expect(second.applied).toEqual([]);
      } finally {
        await cleanup();
      }
    });

    it('runs seeders idempotently', async () => {
      const { db, cleanup } = await create();
      try {
        await db.migrate();
        const first = await db.seed();
        expect(first.applied.length).toBeGreaterThan(0);
        const second = await db.seed();
        expect(second.applied).toEqual([]);
      } finally {
        await cleanup();
      }
    });

    it('commits and rolls back transactions', async () => {
      const { db, cleanup } = await create();
      try {
        await db.migrate();
        const committed = await db.transaction(() => Promise.resolve('done'));
        expect(committed).toBe('done');

        await expect(
          db.transaction(() => {
            throw new Error('rollback probe');
          }),
        ).rejects.toThrow('rollback probe');
      } finally {
        await cleanup();
      }
    });
  });
}

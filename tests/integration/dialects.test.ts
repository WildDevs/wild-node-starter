import { describe, expect, it } from 'vitest';
import { uuidv7 } from 'uuidv7';

import { SequelizeDatabase } from '../../src/adapters/db/sequelize/index.js';
import { SequelizeUsersRepository } from '../../src/adapters/db/sequelize/repositories/users.js';
import { loadConfig } from '../../src/core/config/env.js';
import { createLogger } from '../../src/core/logger.js';

/**
 * Dialect conformance test: runs only when DATABASE_URL is set and the
 * dialect is not sqlite (CI service containers). Proves that migrations,
 * UUIDv7 keys and the users repository work on postgres, mysql and mariadb.
 */

const dialect = process.env.DATABASE_DIALECT ?? 'sqlite';
const enabled = process.env.DATABASE_URL !== undefined && dialect !== 'sqlite';

describe.skipIf(!enabled)(`dialect conformance: ${dialect}`, () => {
  it('migrates, seeds and round-trips a user', async () => {
    const config = loadConfig({
      NODE_ENV: 'test',
      HOST: '127.0.0.1',
      PORT: '3000',
      LOG_LEVEL: 'silent',
      AUTH_MODE: 'allow-all',
      DATABASE_DIALECT: dialect,
      ...(process.env.DATABASE_URL === undefined ? {} : { DATABASE_URL: process.env.DATABASE_URL }),
      CORS_ORIGINS: '',
    });
    const logger = createLogger({ level: 'silent', environment: 'test' });
    const db = new SequelizeDatabase({ config: config.database, logger, environment: 'test' });
    await db.connect();

    try {
      const migrations = await db.migrate();
      expect(Array.isArray(migrations.applied)).toBe(true);
      await db.seed();

      const users = new SequelizeUsersRepository(db.userModel);
      const created = await users.create({
        id: uuidv7(),
        email: `dialect-${dialect}-${Date.now()}@example.com`,
        name: 'Dialect Probe',
      });
      const found = await users.findById(created.id);
      expect(found?.email).toBe(created.email);

      const listed = await users.list({ limit: 5, offset: 0 });
      expect(listed.total).toBeGreaterThan(0);

      await expect(
        db.transaction(() => {
          throw new Error('rollback probe');
        }),
      ).rejects.toThrow('rollback probe');
    } finally {
      await db.close();
    }
  });
});

import { createHash } from 'node:crypto';

import { uuidv7 } from 'uuidv7';

import { describe, expect, it } from 'vitest';

import { Argon2PasswordHasher } from '../../src/adapters/crypto/argon2-hasher.js';
import { TypeOrmDatabase } from '../../src/adapters/db/typeorm/index.js';
import { TypeOrmAuthRepository } from '../../src/adapters/db/typeorm/repositories/auth.js';
import { TypeOrmUsersRepository } from '../../src/adapters/db/typeorm/repositories/users.js';
import { loadConfig } from '../../src/core/config/env.js';
import { createLogger } from '../../src/core/logger.js';
import { createAuthService } from '../../src/features/auth/service.js';

/**
 * Repository conformance for the TypeORM adapter.
 */

async function build() {
  const config = loadConfig({
    NODE_ENV: 'test',
    HOST: '127.0.0.1',
    PORT: '3000',
    LOG_LEVEL: 'silent',
    AUTH_MODE: 'allow-all',
    SESSION_TTL_HOURS: '12',
    VIEWS_DIR: './views',
    DATABASE_DIALECT: 'sqlite',
    SQLITE_PATH: ':memory:',
    CORS_ORIGINS: '',
  });
  const logger = createLogger({ level: 'silent', environment: 'test' });
  const db = new TypeOrmDatabase({ config: config.database, logger, environment: 'test' });
  await db.connect();
  await db.migrate();
  return {
    db,
    users: new TypeOrmUsersRepository(db.dataSource),
    auth: new TypeOrmAuthRepository(db.dataSource),
  };
}

describe('typeorm repositories', () => {
  it('seeds baseline, logs in and resolves roles/permissions', async () => {
    const { db, auth } = await build();
    try {
      const seeded = await db.seed();
      expect(seeded.applied).toEqual(['001-demo-users', '002-rbac-baseline']);

      const admin = await auth.findUserByEmail('admin@example.com');
      expect(admin?.passwordHash?.startsWith('$argon2id$')).toBe(true);

      const service = createAuthService({
        repository: auth,
        hasher: new Argon2PasswordHasher(),
        sessionTtlHours: 12,
      });
      const login = await service.login('admin@example.com', 'admin-dev-password');
      expect(login.principal.roles).toEqual(['admin']);
      expect(login.principal.permissions).toContain('users:write');
      await auth.deleteSession(createHash('sha256').update(login.token).digest('hex'));
    } finally {
      await db.close();
    }
  });

  it('creates and lists users', async () => {
    const { db, users } = await build();
    try {
      const created = await users.create({
        id: uuidv7(),
        email: 'typeorm@example.com',
        name: 'TypeORM User',
      });
      expect(await users.findById(created.id)).toMatchObject({ email: 'typeorm@example.com' });
      expect(await users.findByEmail('typeorm@example.com')).not.toBeNull();
      expect((await users.list({ limit: 10, offset: 0 })).total).toBeGreaterThan(0);
    } finally {
      await db.close();
    }
  });

  it('assigns roles and rejects unknown roles', async () => {
    const { db, auth } = await build();
    try {
      await db.seed();
      const hasher = new Argon2PasswordHasher();
      await auth.createUserWithRole({
        id: uuidv7(),
        email: 'member@example.com',
        name: 'Member',
        passwordHash: await hasher.hash('member-password'),
        roleName: 'member',
      });
      expect(await auth.findUserByEmail('member@example.com')).not.toBeNull();

      await expect(
        auth.createUserWithRole({
          id: uuidv7(),
          email: 'ghost@example.com',
          name: 'Ghost',
          passwordHash: 'x',
          roleName: 'nope',
        }),
      ).rejects.toThrow('role not found');
    } finally {
      await db.close();
    }
  });
});

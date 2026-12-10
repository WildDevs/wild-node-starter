import { createHash } from 'node:crypto';

import { Argon2PasswordHasher } from '../../src/adapters/crypto/argon2-hasher.js';
import { KyselyDatabase } from '../../src/adapters/db/kysely/index.js';
import { KyselyAuthRepository } from '../../src/adapters/db/kysely/repositories/auth.js';
import { KyselyUsersRepository } from '../../src/adapters/db/kysely/repositories/users.js';
import { loadConfig } from '../../src/core/config/env.js';
import { createLogger } from '../../src/core/logger.js';
import { createAuthService } from '../../src/features/auth/service.js';
import { uuidv7 } from 'uuidv7';

import { describe, expect, it } from 'vitest';

/**
 * Repository conformance for the Kysely adapter: users CRUD plus the auth
 * layer (seeded roles/permissions, sessions resolved through joins, role
 * assignment). Runs on in-memory SQLite.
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
  const db = new KyselyDatabase({ config: config.database, logger, environment: 'test' });
  await db.connect();
  await db.migrate();
  const users = new KyselyUsersRepository(db.native);
  const auth = new KyselyAuthRepository(db.native);
  return { db, users, auth };
}

describe('kysely repositories', () => {
  it('seeds the baseline and resolves sessions with roles and permissions', async () => {
    const { db, auth } = await build();
    try {
      const seeded = await db.seed();
      expect(seeded.applied).toEqual(['001-demo-users', '002-rbac-baseline']);

      const admin = await auth.findUserByEmail('admin@example.com');
      expect(admin?.passwordHash?.startsWith('$argon2id$')).toBe(true);

      const hasher = new Argon2PasswordHasher();
      const service = createAuthService({ repository: auth, hasher, sessionTtlHours: 12 });
      const login = await service.login('admin@example.com', 'admin-dev-password');
      expect(login.principal.roles).toEqual(['admin']);
      expect(login.principal.permissions).toContain('users:write');

      await auth.deleteSession(createHash('sha256').update(login.token).digest('hex'));
    } finally {
      await db.close();
    }
  });

  it('creates users and lists them', async () => {
    const { db, users } = await build();
    try {
      const created = await users.create({
        id: uuidv7(),
        email: 'kysely@example.com',
        name: 'Kysely User',
      });
      expect(await users.findById(created.id)).toMatchObject({ email: 'kysely@example.com' });
      expect(await users.findByEmail('kysely@example.com')).not.toBeNull();
      const page = await users.list({ limit: 10, offset: 0 });
      expect(page.total).toBeGreaterThan(0);
    } finally {
      await db.close();
    }
  });

  it('assigns roles by name and rejects unknown roles', async () => {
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
      const member = await auth.findUserByEmail('member@example.com');
      expect(member).not.toBeNull();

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

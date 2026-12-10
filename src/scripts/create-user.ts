import { uuidv7 } from 'uuidv7';

import { Argon2PasswordHasher } from '../adapters/crypto/argon2-hasher.js';
import { SequelizeDatabase } from '../adapters/db/sequelize/index.js';
import { SequelizeAuthRepository } from '../adapters/db/sequelize/repositories/auth.js';
import { loadConfig } from '../core/config/env.js';
import { createLogger } from '../core/logger.js';

/**
 * Creates a user with a password and a role. Intended for operators and
 * development bootstrapping (production admin creation, not an API route).
 *
 * Usage: npm run user:create -- --email admin@example.com --password "..." --role admin
 */

function argument(name: string): string | undefined {
  const index = process.argv.indexOf(`--${name}`);
  if (index === -1) return undefined;
  return process.argv[index + 1];
}

async function main(): Promise<void> {
  const email = argument('email');
  const password = argument('password');
  const role = argument('role') ?? 'member';
  const name = argument('name') ?? email?.split('@')[0] ?? 'User';

  if (email === undefined || password === undefined) {
    console.error('usage: npm run user:create -- --email <email> --password <password> [--role admin|member] [--name "Name"]');
    process.exit(2);
  }
  if (password.length < 8) {
    console.error('password must be at least 8 characters');
    process.exit(2);
  }

  const config = loadConfig();
  const logger = createLogger({ level: config.logLevel, environment: config.environment });
  const db = new SequelizeDatabase({
    config: config.database,
    logger,
    environment: config.environment,
  });

  try {
    await db.connect();
    await db.migrate();

    const repository = new SequelizeAuthRepository({
      userModel: db.userModel,
      roleModel: db.roleModel,
      permissionModel: db.permissionModel,
      sessionModel: db.sessionModel,
      queryInterface: db.queryInterface,
    });
    const hasher = new Argon2PasswordHasher();

    await repository.createUserWithRole({
      id: uuidv7(),
      email: email.trim().toLowerCase(),
      name,
      passwordHash: await hasher.hash(password),
      roleName: role,
    });

    logger.info({ email: email.trim().toLowerCase(), role }, 'user created');
  } finally {
    await db.close();
  }
}

main().catch((error: unknown) => {
  console.error('failed to create user:', error instanceof Error ? error.message : error);
  process.exit(1);
});

import { uuidv7 } from 'uuidv7';

import { Argon2PasswordHasher } from '../adapters/crypto/argon2-hasher.js';
import { createActiveDatabase } from '../adapters/db/active.js';
import { loadConfig } from '../core/config/env.js';
import { createLogger } from '../core/logger.js';
import { assertPassword } from '../core/password-policy.js';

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
  try {
    assertPassword(password, { email, name });
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    if (error instanceof Error && 'detail' in error) {
      console.error(String((error as { detail?: string }).detail ?? ''));
    }
    process.exit(2);
  }

  const config = loadConfig();
  const logger = createLogger({ level: config.logLevel, environment: config.environment });
  const { db, auth } = await createActiveDatabase({
    config: config.database,
    logger,
    environment: config.environment,
  });

  try {
    await db.migrate();
    const hasher = new Argon2PasswordHasher();

    await auth.createUserWithRole({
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

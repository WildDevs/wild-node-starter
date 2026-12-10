import argon2 from 'argon2';

import type { PasswordHasher } from '../../core/ports/password.js';

/**
 * argon2id password hasher. Parameters follow OWASP guidance (64 MiB memory,
 * 3 iterations, parallelism 4) and are encoded in the hash, so raising them
 * later does not invalidate existing hashes.
 */

export class Argon2PasswordHasher implements PasswordHasher {
  async hash(plain: string): Promise<string> {
    return argon2.hash(plain, { type: argon2.argon2id });
  }

  async verify(hash: string, plain: string): Promise<boolean> {
    try {
      return await argon2.verify(hash, plain);
    } catch {
      return false;
    }
  }
}

import { createHash, randomBytes } from 'node:crypto';

import { AppError } from '../../core/errors.js';
import type { Principal } from '../../core/auth.js';
import type { PasswordHasher } from '../../core/ports/password.js';
import type { AuthRepository, LoginResult, SessionSummary } from './auth.repository.js';

/**
 * Session auth service: credential check, opaque bearer tokens (only their
 * SHA-256 hash is stored), principal resolution. Framework-free.
 */

/**
 * A valid argon2 hash used to equalize timing when the email is unknown, so
 * login responses do not reveal which addresses exist.
 */
export const DUMMY_PASSWORD_HASH =
  '$argon2id$v=19$m=65536,t=3,p=4$K8xNIEvxZlOKjVtMeEwc+Q$F/bBbWFRwJXfIysFNsfOX2AzqIyQthZrLgrwOc5rizY';

export interface AuthServiceOptions {
  readonly repository: AuthRepository;
  readonly hasher: PasswordHasher;
  readonly sessionTtlHours: number;
  readonly now?: () => Date;
}

export interface AuthService {
  login(email: string, password: string): Promise<LoginResult>;
  resolve(token: string): Promise<Principal | null>;
  logout(token: string): Promise<void>;
  listSessions(userId: string): Promise<readonly SessionSummary[]>;
  revokeSessions(userId: string, currentToken?: string): Promise<number>;
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

function newToken(): string {
  return randomBytes(32).toString('base64url');
}

export function createAuthService(options: AuthServiceOptions): AuthService {
  const now = options.now ?? (() => new Date());

  async function principalFor(tokenHash: string): Promise<Principal | null> {
    const session = await options.repository.findSession(tokenHash);
    if (session === null) return null;
    if (session.expiresAt.getTime() <= now().getTime()) {
      await options.repository.deleteSession(tokenHash);
      return null;
    }
    return {
      id: session.userId,
      roles: session.roles,
      permissions: session.permissions,
    };
  }

  return {
    async login(email, password) {
      const normalized = email.trim().toLowerCase();
      const user = await options.repository.findUserByEmail(normalized);

      if (user === null || user.passwordHash === null) {
        await options.hasher.verify(DUMMY_PASSWORD_HASH, password);
        throw AppError.unauthorized('Invalid email or password.');
      }

      const valid = await options.hasher.verify(user.passwordHash, password);
      if (!valid) throw AppError.unauthorized('Invalid email or password.');

      const token = newToken();
      const tokenHash = hashToken(token);
      const expiresAt = new Date(now().getTime() + options.sessionTtlHours * 3_600_000);
      await options.repository.deleteExpiredSessions(now());
      await options.repository.createSession({ tokenHash, userId: user.id, expiresAt });

      const principal = await principalFor(tokenHash);
      if (principal === null) throw AppError.internal('Session could not be resolved after login.');
      return { token, principal, expiresAt };
    },

    resolve(token) {
      return principalFor(hashToken(token));
    },

    async logout(token) {
      await options.repository.deleteSession(hashToken(token));
    },

    listSessions(userId) {
      return options.repository.listSessions(userId);
    },

    revokeSessions(userId, currentToken) {
      return options.repository.revokeSessions(
        userId,
        currentToken === undefined ? undefined : hashToken(currentToken),
      );
    },
  };
}

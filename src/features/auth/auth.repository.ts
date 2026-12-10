import type { Principal } from '../../core/auth.js';

/**
 * Persistence port for the auth feature. The Sequelize adapter implements it;
 * services and routes never see SQL or ORM models.
 */

export interface AuthUserRecord {
  readonly id: string;
  readonly email: string;
  readonly name: string;
  readonly passwordHash: string | null;
}

export interface SessionRecord {
  readonly userId: string;
  readonly expiresAt: Date;
  readonly roles: readonly string[];
  readonly permissions: readonly string[];
}

export interface CreateSessionInput {
  readonly tokenHash: string;
  readonly userId: string;
  readonly expiresAt: Date;
}

export interface CreateUserWithRoleInput {
  readonly id: string;
  readonly email: string;
  readonly name: string;
  readonly passwordHash: string;
  readonly roleName: string;
}

export interface AuthRepository {
  findUserByEmail(email: string): Promise<AuthUserRecord | null>;
  createSession(input: CreateSessionInput): Promise<void>;
  findSession(tokenHash: string): Promise<SessionRecord | null>;
  deleteSession(tokenHash: string): Promise<void>;
  createUserWithRole(input: CreateUserWithRoleInput): Promise<void>;
}

export interface LoginResult {
  readonly token: string;
  readonly principal: Principal;
  readonly expiresAt: Date;
}

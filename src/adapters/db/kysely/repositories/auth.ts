import { sql, type Kysely } from 'kysely';

import type {
  AuthRepository,
  AuthUserRecord,
  CreateSessionInput,
  CreateUserWithRoleInput,
  SessionRecord,
  SessionSummary,
} from '../../../../features/auth/auth.repository.js';
import type { StarterDatabase } from '../migrations.js';

/**
 * Kysely implementation of the auth repository: users, sessions and the
 * role/permission joins, all on the shared schema.
 */

interface SessionRow {
  readonly user_id: string;
  readonly expires_at: string;
  readonly role_name: string | null;
  readonly permission_code: string | null;
}

export class KyselyAuthRepository implements AuthRepository {
  constructor(private readonly db: Kysely<StarterDatabase>) {}

  async findUserByEmail(email: string): Promise<AuthUserRecord | null> {
    const row = await this.db
      .selectFrom('users')
      .select(['id', 'email', 'name', 'password_hash'])
      .where('email', '=', email)
      .executeTakeFirst();
    if (row === undefined) return null;
    return {
      id: row.id,
      email: row.email,
      name: row.name,
      passwordHash: row.password_hash ?? null,
    };
  }

  async createSession(input: CreateSessionInput): Promise<void> {
    await this.db
      .insertInto('sessions')
      .values({
        token_hash: input.tokenHash,
        user_id: input.userId,
        expires_at: input.expiresAt.toISOString(),
        created_at: new Date().toISOString(),
      })
      .execute();
  }

  async findSession(tokenHash: string): Promise<SessionRecord | null> {
    const rows = await this.db
      .selectFrom('sessions as s')
      .innerJoin('users as u', 'u.id', 's.user_id')
      .leftJoin('user_roles as ur', 'ur.user_id', 'u.id')
      .leftJoin('roles as r', 'r.id', 'ur.role_id')
      .leftJoin('role_permissions as rp', 'rp.role_id', 'r.id')
      .leftJoin('permissions as p', 'p.id', 'rp.permission_id')
      .select(['s.user_id', 's.expires_at', 'r.name as role_name', 'p.code as permission_code'])
      .where('s.token_hash', '=', tokenHash)
      .execute();
    if (rows.length === 0) return null;

    const [first] = rows as readonly SessionRow[];
    if (first === undefined) return null;
    const roles = [...new Set(rows.map((row) => row.role_name).filter(isString))];
    const permissions = [...new Set(rows.map((row) => row.permission_code).filter(isString))];
    return {
      userId: first.user_id,
      expiresAt: new Date(first.expires_at),
      roles,
      permissions,
    };
  }

  async deleteSession(tokenHash: string): Promise<void> {
    await this.db.deleteFrom('sessions').where('token_hash', '=', tokenHash).execute();
  }

  async listSessions(userId: string): Promise<readonly SessionSummary[]> {
    const result = await sql<{ token_hash: string; created_at: string; expires_at: string }>`
      select token_hash, created_at, expires_at from sessions
      where user_id = ${userId} order by created_at desc
    `.execute(this.db);
    return result.rows.map((row) => ({
      id: row.token_hash.slice(0, 16),
      createdAt: new Date(row.created_at),
      expiresAt: new Date(row.expires_at),
    }));
  }

  async revokeSessions(userId: string, exceptTokenHash?: string): Promise<number> {
    const result =
      exceptTokenHash === undefined
        ? await this.db.deleteFrom('sessions').where('user_id', '=', userId).executeTakeFirst()
        : await this.db
            .deleteFrom('sessions')
            .where('user_id', '=', userId)
            .where('token_hash', '<>', exceptTokenHash)
            .executeTakeFirst();
    return Number(result.numDeletedRows ?? 0);
  }

  async deleteExpiredSessions(now: Date): Promise<number> {
    const result = await this.db
      .deleteFrom('sessions')
      .where('expires_at', '<', now.toISOString())
      .executeTakeFirst();
    return Number(result.numDeletedRows ?? 0);
  }

  async createUserWithRole(input: CreateUserWithRoleInput): Promise<void> {
    await this.db.transaction().execute(async (trx) => {
      const now = new Date().toISOString();
      await trx
        .insertInto('users')
        .values({
          id: input.id,
          email: input.email,
          name: input.name,
          password_hash: input.passwordHash,
          created_at: now,
          updated_at: now,
        })
        .execute();
      const role = await trx
        .selectFrom('roles')
        .select('id')
        .where('name', '=', input.roleName)
        .executeTakeFirst();
      if (role === undefined) throw new Error(`role not found: ${input.roleName}`);
      await trx.insertInto('user_roles').values({ user_id: input.id, role_id: role.id }).execute();
    });
  }
}

function isString(value: string | null): value is string {
  return typeof value === 'string' && value.length > 0;
}

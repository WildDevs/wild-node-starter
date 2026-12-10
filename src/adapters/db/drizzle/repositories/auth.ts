import { sql } from 'drizzle-orm';

import type {
  AuthRepository,
  AuthUserRecord,
  CreateSessionInput,
  CreateUserWithRoleInput,
  SessionRecord,
} from '../../../../features/auth/auth.repository.js';
import type { QueryExecutor } from '../executor.js';

/**
 * Drizzle implementation of the auth repository: sessions resolve roles and
 * permissions through the join tables in one query.
 */

interface SessionRow {
  readonly user_id: string;
  readonly expires_at: string;
  readonly role_name: string | null;
  readonly permission_code: string | null;
}

export class DrizzleAuthRepository implements AuthRepository {
  constructor(private readonly executor: QueryExecutor) {}

  async findUserByEmail(email: string): Promise<AuthUserRecord | null> {
    const rows = await this.executor.rows<{
      id: string;
      email: string;
      name: string;
      password_hash: string | null;
    }>(sql`select id, email, name, password_hash from users where email = ${email}`);
    const [row] = rows;
    if (row === undefined) return null;
    return { id: row.id, email: row.email, name: row.name, passwordHash: row.password_hash };
  }

  async createSession(input: CreateSessionInput): Promise<void> {
    await this.executor.run(sql`
      insert into sessions (token_hash, user_id, expires_at, created_at)
      values (${input.tokenHash}, ${input.userId}, ${input.expiresAt.toISOString()}, ${new Date().toISOString()})
    `);
  }

  async findSession(tokenHash: string): Promise<SessionRecord | null> {
    const rows = await this.executor.rows<SessionRow>(sql`
      select s.user_id, s.expires_at, r.name as role_name, p.code as permission_code
      from sessions s
      inner join users u on u.id = s.user_id
      left join user_roles ur on ur.user_id = u.id
      left join roles r on r.id = ur.role_id
      left join role_permissions rp on rp.role_id = r.id
      left join permissions p on p.id = rp.permission_id
      where s.token_hash = ${tokenHash}
    `);
    const [first] = rows;
    if (first === undefined) return null;
    return {
      userId: first.user_id,
      expiresAt: new Date(first.expires_at),
      roles: [...new Set(rows.map((row) => row.role_name).filter(isString))],
      permissions: [...new Set(rows.map((row) => row.permission_code).filter(isString))],
    };
  }

  async deleteSession(tokenHash: string): Promise<void> {
    await this.executor.run(sql`delete from sessions where token_hash = ${tokenHash}`);
  }

  async createUserWithRole(input: CreateUserWithRoleInput): Promise<void> {
    await this.executor.transaction(async (executor) => {
      const now = new Date().toISOString();
      await executor.run(sql`
        insert into users (id, email, name, password_hash, created_at, updated_at)
        values (${input.id}, ${input.email}, ${input.name}, ${input.passwordHash}, ${now}, ${now})
      `);
      const rows = await executor.rows<{ id: string }>(
        sql`select id from roles where name = ${input.roleName}`,
      );
      const [role] = rows;
      if (role === undefined) throw new Error(`role not found: ${input.roleName}`);
      await executor.run(sql`
        insert into user_roles (user_id, role_id) values (${input.id}, ${role.id})
      `);
    });
  }
}

function isString(value: string | null): value is string {
  return typeof value === 'string' && value.length > 0;
}

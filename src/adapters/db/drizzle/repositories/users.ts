import { sql } from 'drizzle-orm';

import type {
  CreateUserInput,
  UserRecord,
  UsersRepository,
} from '../../../../features/users/users.repository.js';
import type { QueryExecutor } from '../executor.js';

/**
 * Drizzle implementation of the users repository, expressed as drizzle SQL
 * templates executed through the adapter's QueryExecutor (portable across
 * the drivers).
 */

interface UserRow {
  readonly id: string;
  readonly email: string;
  readonly name: string;
  readonly created_at: string;
}

function toRecord(row: UserRow): UserRecord {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    createdAt: new Date(row.created_at),
  };
}

export class DrizzleUsersRepository implements UsersRepository {
  constructor(private readonly executor: QueryExecutor) {}

  async create(input: CreateUserInput): Promise<UserRecord> {
    const now = new Date().toISOString();
    await this.executor.run(sql`
      insert into users (id, email, name, password_hash, created_at, updated_at)
      values (${input.id}, ${input.email}, ${input.name}, null, ${now}, ${now})
    `);
    return { id: input.id, email: input.email, name: input.name, createdAt: new Date(now) };
  }

  async findById(id: string): Promise<UserRecord | null> {
    const rows = await this.executor.rows<UserRow>(sql`
      select id, email, name, created_at from users where id = ${id}
    `);
    const [row] = rows;
    return row === undefined ? null : toRecord(row);
  }

  async findByEmail(email: string): Promise<UserRecord | null> {
    const rows = await this.executor.rows<UserRow>(sql`
      select id, email, name, created_at from users where email = ${email}
    `);
    const [row] = rows;
    return row === undefined ? null : toRecord(row);
  }

  async list(options: { limit: number; offset: number }): Promise<{
    rows: UserRecord[];
    total: number;
  }> {
    const rows = await this.executor.rows<UserRow>(sql`
      select id, email, name, created_at from users
      order by created_at desc limit ${options.limit} offset ${options.offset}
    `);
    const countRows = await this.executor.rows<{ count: string | number }>(
      sql`select count(*) as count from users`,
    );
    const [countRow] = countRows;
    return { rows: rows.map(toRecord), total: Number(countRow?.count ?? 0) };
  }
}

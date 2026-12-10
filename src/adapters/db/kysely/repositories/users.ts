import type { Kysely } from 'kysely';

import type {
  CreateUserInput,
  UserRecord,
  UsersRepository,
} from '../../../../features/users/users.repository.js';
import type { StarterDatabase } from '../migrations.js';

/**
 * Kysely implementation of the users repository. Timestamps are stored as
 * ISO strings and mapped back to Date at the port boundary.
 */

export class KyselyUsersRepository implements UsersRepository {
  constructor(private readonly db: Kysely<StarterDatabase>) {}

  async create(input: CreateUserInput): Promise<UserRecord> {
    const now = new Date().toISOString();
    await this.db
      .insertInto('users')
      .values({
        id: input.id,
        email: input.email,
        name: input.name,
        password_hash: null,
        created_at: now,
        updated_at: now,
      })
      .execute();
    return { id: input.id, email: input.email, name: input.name, createdAt: new Date(now) };
  }

  async findById(id: string): Promise<UserRecord | null> {
    const row = await this.db
      .selectFrom('users')
      .selectAll()
      .where('id', '=', id)
      .executeTakeFirst();
    return row === undefined ? null : toRecord(row);
  }

  async findByEmail(email: string): Promise<UserRecord | null> {
    const row = await this.db
      .selectFrom('users')
      .selectAll()
      .where('email', '=', email)
      .executeTakeFirst();
    return row === undefined ? null : toRecord(row);
  }

  async list(options: { limit: number; offset: number }): Promise<{
    rows: UserRecord[];
    total: number;
  }> {
    const rows = await this.db
      .selectFrom('users')
      .selectAll()
      .orderBy('created_at', 'desc')
      .limit(options.limit)
      .offset(options.offset)
      .execute();
    const countRow = await this.db
      .selectFrom('users')
      .select(({ fn }) => fn.countAll<string | number>().as('count'))
      .executeTakeFirst();
    return {
      rows: rows.map(toRecord),
      total: Number(countRow?.count ?? 0),
    };
  }
}

function toRecord(row: {
  id: string;
  email: string;
  name: string;
  created_at: string;
}): UserRecord {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    createdAt: new Date(row.created_at),
  };
}

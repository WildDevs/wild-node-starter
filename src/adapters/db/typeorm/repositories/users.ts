import type { DataSource } from 'typeorm';

import type {
  CreateUserInput,
  UserRecord,
  UsersRepository,
} from '../../../../features/users/users.repository.js';
import { User } from '../entities.js';

/**
 * TypeORM users repository on explicit-column entities.
 */

function toRecord(row: User): UserRecord {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    createdAt: new Date(row.createdAt),
  };
}

export class TypeOrmUsersRepository implements UsersRepository {
  constructor(private readonly dataSource: DataSource) {}

  async create(input: CreateUserInput): Promise<UserRecord> {
    const now = new Date().toISOString();
    const repository = this.dataSource.getRepository(User);
    await repository.save({
      id: input.id,
      email: input.email,
      name: input.name,
      passwordHash: null,
      createdAt: now,
      updatedAt: now,
    });
    return { id: input.id, email: input.email, name: input.name, createdAt: new Date(now) };
  }

  async findById(id: string): Promise<UserRecord | null> {
    const row = await this.dataSource.getRepository(User).findOne({ where: { id } });
    return row === null ? null : toRecord(row);
  }

  async findByEmail(email: string): Promise<UserRecord | null> {
    const row = await this.dataSource.getRepository(User).findOne({ where: { email } });
    return row === null ? null : toRecord(row);
  }

  async list(options: { limit: number; offset: number }): Promise<{
    rows: UserRecord[];
    total: number;
  }> {
    const [rows, total] = await this.dataSource.getRepository(User).findAndCount({
      order: { createdAt: 'DESC' },
      skip: options.offset,
      take: options.limit,
    });
    return { rows: rows.map(toRecord), total };
  }
}

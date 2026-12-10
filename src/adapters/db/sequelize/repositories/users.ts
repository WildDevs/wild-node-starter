import type { UserModel, UserModelStatic } from '../models/user.js';
import type {
  CreateUserInput,
  UserRecord,
  UsersRepository,
} from '../../../../features/users/users.repository.js';

/**
 * Sequelize implementation of the users repository. Only this file (and the
 * model) knows about Sequelize; services talk to UsersRepository.
 */

function toRecord(row: UserModel): UserRecord {
  const data = row.get() as unknown as {
    id: string;
    email: string;
    name: string;
    createdAt: Date;
  };
  return {
    id: data.id,
    email: data.email,
    name: data.name,
    createdAt: data.createdAt,
  };
}

export class SequelizeUsersRepository implements UsersRepository {
  constructor(private readonly model: UserModelStatic) {}

  async create(input: CreateUserInput): Promise<UserRecord> {
    const row = await this.model.create({ id: input.id, email: input.email, name: input.name });
    return toRecord(row);
  }

  async findById(id: string): Promise<UserRecord | null> {
    const row = await this.model.findByPk(id);
    return row === null ? null : toRecord(row);
  }

  async findByEmail(email: string): Promise<UserRecord | null> {
    const row = await this.model.findOne({ where: { email } });
    return row === null ? null : toRecord(row);
  }

  async list(options: { limit: number; offset: number }): Promise<{
    rows: UserRecord[];
    total: number;
  }> {
    const result = await this.model.findAndCountAll({
      limit: options.limit,
      offset: options.offset,
      order: [['createdAt', 'DESC']],
    });
    return { rows: result.rows.map(toRecord), total: result.count };
  }
}

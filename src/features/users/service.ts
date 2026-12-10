import type { Logger } from '../../core/logger.js';
import { AppError } from '../../core/errors.js';
import { parsePageQuery, toOffset, toPageResult } from '../../core/pagination.js';
import { uuidv7 } from 'uuidv7';

import type { UsersRepository, UsersService } from './users.repository.js';

/**
 * Users service: business rules only. Email uniqueness is enforced here and
 * backed by the unique index in the database.
 */

export function createUsersService(repository: UsersRepository, logger: Logger): UsersService {
  return {
    async create(input) {
      const email = input.email.trim().toLowerCase();
      const name = input.name.trim();

      const existing = await repository.findByEmail(email);
      if (existing !== null) {
        throw AppError.conflict(`A user with email "${email}" already exists.`);
      }

      const user = await repository.create({ id: uuidv7(), email, name });
      logger.info({ userId: user.id }, 'user created');
      return user;
    },

    async getById(id) {
      const user = await repository.findById(id);
      if (user === null) {
        throw AppError.notFound(`User "${id}" does not exist.`);
      }
      return user;
    },

    async list(query) {
      const page = parsePageQuery(query);
      const { rows, total } = await repository.list({
        limit: page.pageSize,
        offset: toOffset(page),
      });
      return toPageResult(rows, total, page);
    },
  };
}

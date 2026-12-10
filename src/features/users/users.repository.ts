import type { PageQuery, PageResult } from '../../core/pagination.js';

/**
 * Domain types for the users feature. Nothing here imports Sequelize or
 * Fastify: the feature is the stable center, adapters and frameworks rotate.
 */

export interface UserRecord {
  readonly id: string;
  readonly email: string;
  readonly name: string;
  readonly createdAt: Date;
}

export interface CreateUserInput {
  readonly id: string;
  readonly email: string;
  readonly name: string;
}

export interface UsersRepository {
  create(input: CreateUserInput): Promise<UserRecord>;
  findById(id: string): Promise<UserRecord | null>;
  findByEmail(email: string): Promise<UserRecord | null>;
  list(options: { limit: number; offset: number }): Promise<{ rows: UserRecord[]; total: number }>;
}

export interface UsersService {
  create(input: { email: string; name: string }): Promise<UserRecord>;
  getById(id: string): Promise<UserRecord>;
  list(query: { page?: unknown; pageSize?: unknown }): Promise<PageResult<UserRecord>>;
}

export type { PageQuery, PageResult };

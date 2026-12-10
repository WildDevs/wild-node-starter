import type { PrismaClient } from '@prisma/client';

import type {
  CreateUserInput,
  UserRecord,
  UsersRepository,
} from '../../../../features/users/users.repository.js';

/**
 * Prisma users repository.
 */

export class PrismaUsersRepository implements UsersRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async create(input: CreateUserInput): Promise<UserRecord> {
    const row = await this.prisma.user.create({
      data: { id: input.id, email: input.email, name: input.name },
    });
    return {
      id: row.id,
      email: row.email,
      name: row.name,
      createdAt: row.createdAt,
    };
  }

  async findById(id: string): Promise<UserRecord | null> {
    const row = await this.prisma.user.findUnique({ where: { id } });
    if (row === null) return null;
    return { id: row.id, email: row.email, name: row.name, createdAt: row.createdAt };
  }

  async findByEmail(email: string): Promise<UserRecord | null> {
    const row = await this.prisma.user.findUnique({ where: { email } });
    if (row === null) return null;
    return { id: row.id, email: row.email, name: row.name, createdAt: row.createdAt };
  }

  async list(options: { limit: number; offset: number }): Promise<{
    rows: UserRecord[];
    total: number;
  }> {
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        orderBy: { createdAt: 'desc' },
        skip: options.offset,
        take: options.limit,
      }),
      this.prisma.user.count(),
    ]);
    return {
      rows: rows.map((row) => ({
        id: row.id,
        email: row.email,
        name: row.name,
        createdAt: row.createdAt,
      })),
      total,
    };
  }
}

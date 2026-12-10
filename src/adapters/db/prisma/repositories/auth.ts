import type { PrismaClient } from '@prisma/client';

import type {
  AuthRepository,
  AuthUserRecord,
  CreateSessionInput,
  CreateUserWithRoleInput,
  SessionRecord,
} from '../../../../features/auth/auth.repository.js';

/**
 * Prisma auth repository: sessions resolve roles and permissions through
 * nested relation selects on the join models.
 */

export class PrismaAuthRepository implements AuthRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findUserByEmail(email: string): Promise<AuthUserRecord | null> {
    const row = await this.prisma.user.findUnique({ where: { email } });
    if (row === null) return null;
    return { id: row.id, email: row.email, name: row.name, passwordHash: row.passwordHash };
  }

  async createSession(input: CreateSessionInput): Promise<void> {
    await this.prisma.session.create({
      data: {
        tokenHash: input.tokenHash,
        userId: input.userId,
        expiresAt: input.expiresAt,
      },
    });
  }

  async findSession(tokenHash: string): Promise<SessionRecord | null> {
    const session = await this.prisma.session.findUnique({ where: { tokenHash } });
    if (session === null) return null;
    const assignments = await this.prisma.userRole.findMany({
      where: { userId: session.userId },
      select: {
        role: {
          select: {
            name: true,
            permissions: { select: { permission: { select: { code: true } } } },
          },
        },
      },
    });
    const roles = new Set<string>();
    const permissions = new Set<string>();
    for (const assignment of assignments) {
      roles.add(assignment.role.name);
      for (const grant of assignment.role.permissions) {
        permissions.add(grant.permission.code);
      }
    }
    return {
      userId: session.userId,
      expiresAt: session.expiresAt,
      roles: [...roles],
      permissions: [...permissions],
    };
  }

  async deleteSession(tokenHash: string): Promise<void> {
    await this.prisma.session.deleteMany({ where: { tokenHash } });
  }

  async createUserWithRole(input: CreateUserWithRoleInput): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await tx.user.create({
        data: {
          id: input.id,
          email: input.email,
          name: input.name,
          passwordHash: input.passwordHash,
        },
      });
      const role = await tx.role.findUnique({ where: { name: input.roleName } });
      if (role === null) throw new Error(`role not found: ${input.roleName}`);
      await tx.userRole.create({ data: { userId: input.id, roleId: role.id } });
    });
  }
}

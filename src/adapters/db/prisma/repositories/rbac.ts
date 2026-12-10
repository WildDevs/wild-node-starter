import type { PrismaClient } from '@prisma/client';

import type {
  AssignRoleResult,
  PermissionRecord,
  RbacRepository,
  RoleRecord,
} from '../../../../core/ports/rbac.js';

/**
 * Prisma RBAC repository with nested role/permission selects.
 */

type RoleWithPermissions = {
  id: string;
  name: string;
  description: string | null;
  permissions: { permission: { code: string } }[];
};

function toRole(role: RoleWithPermissions): RoleRecord {
  return {
    id: role.id,
    name: role.name,
    description: role.description,
    permissions: role.permissions.map((grant) => grant.permission.code).sort(),
  };
}

const roleInclude = {
  permissions: { select: { permission: { select: { code: true } } } },
} as const;

export class PrismaRbacRepository implements RbacRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async listRoles(): Promise<readonly RoleRecord[]> {
    const roles = await this.prisma.role.findMany({
      include: roleInclude,
      orderBy: { name: 'asc' },
    });
    return roles.map(toRole);
  }

  async listPermissions(): Promise<readonly PermissionRecord[]> {
    const permissions = await this.prisma.permission.findMany({ orderBy: { code: 'asc' } });
    return permissions.map((permission) => ({
      id: permission.id,
      code: permission.code,
      description: permission.description,
    }));
  }

  async listUserRoles(userId: string): Promise<readonly RoleRecord[]> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { roles: { select: { role: { include: roleInclude } } } },
    });
    return (user?.roles ?? []).map((entry) => toRole(entry.role));
  }

  async assignRole(userId: string, roleId: string): Promise<AssignRoleResult> {
    const [user, role] = await Promise.all([
      this.prisma.user.findUnique({ where: { id: userId }, select: { id: true } }),
      this.prisma.role.findUnique({ where: { id: roleId }, select: { id: true } }),
    ]);
    if (user === null) return 'user-not-found';
    if (role === null) return 'role-not-found';
    await this.prisma.userRole.upsert({
      where: { userId_roleId: { userId, roleId } },
      create: { userId, roleId },
      update: {},
    });
    return 'assigned';
  }

  async revokeRole(userId: string, roleId: string): Promise<boolean> {
    const result = await this.prisma.userRole.deleteMany({ where: { userId, roleId } });
    return result.count > 0;
  }
}

import { In, type DataSource } from 'typeorm';

import type {
  AssignRoleResult,
  PermissionRecord,
  RbacRepository,
  RoleRecord,
} from '../../../../core/ports/rbac.js';
import { Permission, Role, RolePermission, User, UserRole } from '../entities.js';

/**
 * TypeORM RBAC repository over the explicit join entities.
 */

export class TypeOrmRbacRepository implements RbacRepository {
  constructor(private readonly dataSource: DataSource) {}

  async listRoles(): Promise<readonly RoleRecord[]> {
    const roles = await this.dataSource.getRepository(Role).find({ order: { name: 'ASC' } });
    const permissions = await this.permissionsByRole();
    return roles.map((role) => ({
      id: role.id,
      name: role.name,
      description: role.description,
      permissions: (permissions.get(role.id) ?? []).sort(),
    }));
  }

  async listPermissions(): Promise<readonly PermissionRecord[]> {
    const permissions = await this.dataSource.getRepository(Permission).find({
      order: { code: 'ASC' },
    });
    return permissions.map((permission) => ({
      id: permission.id,
      code: permission.code,
      description: permission.description,
    }));
  }

  async listUserRoles(userId: string): Promise<readonly RoleRecord[]> {
    const assignments = await this.dataSource.getRepository(UserRole).find({ where: { userId } });
    const roleIds = assignments.map((assignment) => assignment.roleId);
    if (roleIds.length === 0) return [];
    const roles = await this.dataSource.getRepository(Role).find({
      where: { id: In(roleIds) },
      order: { name: 'ASC' },
    });
    const permissions = await this.permissionsByRole();
    return roles.map((role) => ({
      id: role.id,
      name: role.name,
      description: role.description,
      permissions: (permissions.get(role.id) ?? []).sort(),
    }));
  }

  async assignRole(userId: string, roleId: string): Promise<AssignRoleResult> {
    const [user, role] = await Promise.all([
      this.dataSource.getRepository(User).findOne({ where: { id: userId } }),
      this.dataSource.getRepository(Role).findOne({ where: { id: roleId } }),
    ]);
    if (user === null) return 'user-not-found';
    if (role === null) return 'role-not-found';
    const repository = this.dataSource.getRepository(UserRole);
    const existing = await repository.findOne({ where: { userId, roleId } });
    if (existing !== null) return 'already-assigned';
    await repository.save({ userId, roleId });
    return 'assigned';
  }

  async revokeRole(userId: string, roleId: string): Promise<boolean> {
    const result = await this.dataSource.getRepository(UserRole).delete({ userId, roleId });
    return (result.affected ?? 0) > 0;
  }

  private async permissionsByRole(): Promise<Map<string, string[]>> {
    const rows = await this.dataSource
      .createQueryBuilder()
      .select('rp.role_id', 'roleId')
      .addSelect('p.code', 'code')
      .from(RolePermission, 'rp')
      .innerJoin(Permission, 'p', 'p.id = rp.permission_id')
      .getRawMany<{ roleId: string; code: string }>();

    const map = new Map<string, string[]>();
    for (const row of rows) {
      const codes = map.get(row.roleId) ?? [];
      codes.push(row.code);
      map.set(row.roleId, codes);
    }
    return map;
  }
}

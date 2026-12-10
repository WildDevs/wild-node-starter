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

  async createRole(input: {
    id: string;
    name: string;
    description: string | null;
    permissionCodes: readonly string[];
  }): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      await manager.getRepository(Role).save({ id: input.id, name: input.name, description: input.description });
      const permissions = await manager.getRepository(Permission).find({
        where: { code: In([...input.permissionCodes]) },
      });
      const grants = permissions.map((permission) => ({
        roleId: input.id,
        permissionId: permission.id,
      }));
      if (grants.length > 0) await manager.getRepository(RolePermission).save(grants);
    });
  }

  async updateRole(input: {
    id: string;
    description: string | null;
    permissionCodes?: readonly string[];
  }): Promise<RoleRecord | null> {
    return this.dataSource.transaction(async (manager) => {
      const role = await manager.getRepository(Role).findOne({ where: { id: input.id } });
      if (role === null) return null;
      await manager.getRepository(Role).update({ id: input.id }, { description: input.description });
      let codes: readonly string[];
      if (input.permissionCodes !== undefined) {
        await manager.getRepository(RolePermission).delete({ roleId: input.id });
        const permissions = await manager.getRepository(Permission).find({
          where: { code: In([...input.permissionCodes]) },
        });
        if (permissions.length > 0) {
          await manager.getRepository(RolePermission).save(
            permissions.map((permission) => ({ roleId: input.id, permissionId: permission.id })),
          );
        }
        codes = permissions.map((permission) => permission.code);
      } else {
        codes = [...(await this.permissionsByRole()).get(input.id) ?? []];
      }
      return { id: role.id, name: role.name, description: input.description, permissions: [...codes].sort() };
    });
  }

  async deleteRole(id: string): Promise<boolean> {
    return this.dataSource.transaction(async (manager) => {
      const role = await manager.getRepository(Role).findOne({ where: { id } });
      if (role === null) return false;
      await manager.getRepository(RolePermission).delete({ roleId: id });
      await manager.getRepository(UserRole).delete({ roleId: id });
      await manager.getRepository(Role).delete({ id });
      return true;
    });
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

import type { QueryInterface } from 'sequelize';

import type {
  AssignRoleResult,
  PermissionRecord,
  RbacRepository,
  RoleRecord,
} from '../../../../core/ports/rbac.js';
import type { PermissionAttributes, PermissionModel, RoleModel } from '../models/rbac.js';
import type { UserModelStatic } from '../models/user.js';

/**
 * Sequelize RBAC repository: role/permission catalogs and user-role
 * assignments through the association tables exposed by the models.
 */

interface RoleWithPermissions {
  readonly id: string;
  readonly name: string;
  readonly description: string | null;
  readonly permissions?: readonly { readonly code: string }[];
}

export interface SequelizeRbacRepositoryDeps {
  readonly roleModel: RoleModel;
  readonly permissionModel: PermissionModel;
  readonly userModel: UserModelStatic;
  readonly queryInterface: QueryInterface;
}

export class SequelizeRbacRepository implements RbacRepository {
  constructor(private readonly deps: SequelizeRbacRepositoryDeps) {}

  async listRoles(): Promise<readonly RoleRecord[]> {
    const roles = (await this.deps.roleModel.findAll({
      include: [{ model: this.deps.permissionModel, as: 'permissions' }],
      order: [['name', 'ASC']],
    })) as unknown as readonly RoleWithPermissions[];
    return roles.map(toRole);
  }

  async listPermissions(): Promise<readonly PermissionRecord[]> {
    const permissions = await this.deps.permissionModel.findAll({ order: [['code', 'ASC']] });
    return permissions.map((permission) => {
      const row = permission as unknown as PermissionAttributes;
      return { id: row.id, code: row.code, description: row.description };
    });
  }

  async listUserRoles(userId: string): Promise<readonly RoleRecord[]> {
    const user = (await this.deps.userModel.findByPk(userId, {
      include: [
        {
          model: this.deps.roleModel,
          as: 'roles',
          include: [{ model: this.deps.permissionModel, as: 'permissions' }],
        },
      ],
    })) as unknown as { readonly roles?: readonly RoleWithPermissions[] } | null;
    return (user?.roles ?? []).map(toRole);
  }

  async assignRole(userId: string, roleId: string): Promise<AssignRoleResult> {
    const [user, role] = await Promise.all([
      this.deps.userModel.findByPk(userId),
      this.deps.roleModel.findByPk(roleId),
    ]);
    if (user === null) return 'user-not-found';
    if (role === null) return 'role-not-found';

    const existing = (await this.deps.queryInterface.select(null, 'user_roles', {
      where: { user_id: userId, role_id: roleId },
    })) as readonly unknown[];
    if (existing.length > 0) return 'already-assigned';

    await this.deps.queryInterface.bulkInsert('user_roles', [
      { user_id: userId, role_id: roleId },
    ]);
    return 'assigned';
  }

  async revokeRole(userId: string, roleId: string): Promise<boolean> {
    const existing = (await this.deps.queryInterface.select(null, 'user_roles', {
      where: { user_id: userId, role_id: roleId },
    })) as readonly unknown[];
    if (existing.length === 0) return false;

    await this.deps.queryInterface.sequelize.query(
      'delete from user_roles where user_id = ? and role_id = ?',
      { replacements: [userId, roleId] },
    );
    return true;
  }
}

function toRole(role: RoleWithPermissions): RoleRecord {
  return {
    id: role.id,
    name: role.name,
    description: role.description,
    permissions: (role.permissions ?? []).map((permission) => permission.code).sort(),
  };
}

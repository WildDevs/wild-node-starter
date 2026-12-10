import { sql, type Kysely } from 'kysely';

import type {
  AssignRoleResult,
  PermissionRecord,
  RbacRepository,
  RoleRecord,
} from '../../../../core/ports/rbac.js';
import type { StarterDatabase } from '../migrations.js';

/**
 * Kysely RBAC repository: joins through the role/permission association
 * tables and inserts into user_roles.
 */

interface RoleRow {
  readonly id: string;
  readonly name: string;
  readonly description: string | null;
  readonly code: string | null;
}

function toRoles(rows: readonly RoleRow[]): readonly RoleRecord[] {
  const roles = new Map<string, { name: string; description: string | null; permissions: string[] }>();
  for (const row of rows) {
    const role = roles.get(row.id) ?? {
      name: row.name,
      description: row.description,
      permissions: [],
    };
    if (row.code !== null) role.permissions.push(row.code);
    roles.set(row.id, role);
  }
  return [...roles.entries()]
    .map(([id, role]) => ({ id, ...role, permissions: role.permissions.sort() }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export class KyselyRbacRepository implements RbacRepository {
  constructor(private readonly db: Kysely<StarterDatabase>) {}

  async listRoles(): Promise<readonly RoleRecord[]> {
    const result = await sql<RoleRow>`
      select roles.id, roles.name, roles.description, permissions.code
      from roles
      left join role_permissions on role_permissions.role_id = roles.id
      left join permissions on permissions.id = role_permissions.permission_id
      order by roles.name
    `.execute(this.db);
    return toRoles(result.rows);
  }

  async listPermissions(): Promise<readonly PermissionRecord[]> {
    const permissions = await this.db
      .selectFrom('permissions')
      .selectAll()
      .orderBy('code')
      .execute();
    return permissions.map((permission) => ({
      id: permission.id,
      code: permission.code,
      description: permission.description,
    }));
  }

  async listUserRoles(userId: string): Promise<readonly RoleRecord[]> {
    const result = await sql<RoleRow>`
      select roles.id, roles.name, roles.description, permissions.code
      from user_roles
      inner join roles on roles.id = user_roles.role_id
      left join role_permissions on role_permissions.role_id = roles.id
      left join permissions on permissions.id = role_permissions.permission_id
      where user_roles.user_id = ${userId}
      order by roles.name
    `.execute(this.db);
    return toRoles(result.rows);
  }

  async assignRole(userId: string, roleId: string): Promise<AssignRoleResult> {
    const user = await this.db
      .selectFrom('users')
      .select('id')
      .where('id', '=', userId)
      .executeTakeFirst();
    if (user === undefined) return 'user-not-found';
    const role = await this.db
      .selectFrom('roles')
      .select('id')
      .where('id', '=', roleId)
      .executeTakeFirst();
    if (role === undefined) return 'role-not-found';
    const existing = await this.db
      .selectFrom('user_roles')
      .selectAll()
      .where('user_id', '=', userId)
      .where('role_id', '=', roleId)
      .executeTakeFirst();
    if (existing !== undefined) return 'already-assigned';
    await this.db.insertInto('user_roles').values({ user_id: userId, role_id: roleId }).execute();
    return 'assigned';
  }

  async revokeRole(userId: string, roleId: string): Promise<boolean> {
    const result = await this.db
      .deleteFrom('user_roles')
      .where('user_id', '=', userId)
      .where('role_id', '=', roleId)
      .executeTakeFirst();
    return Number(result.numDeletedRows ?? 0) > 0;
  }
}

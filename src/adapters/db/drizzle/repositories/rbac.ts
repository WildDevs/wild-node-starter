import { sql } from 'drizzle-orm';

import type {
  AssignRoleResult,
  PermissionRecord,
  RbacRepository,
  RoleRecord,
} from '../../../../core/ports/rbac.js';
import type { QueryExecutor } from '../executor.js';

/**
 * Drizzle RBAC repository on the shared SQL executor.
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

export class DrizzleRbacRepository implements RbacRepository {
  constructor(private readonly executor: QueryExecutor) {}

  async listRoles(): Promise<readonly RoleRecord[]> {
    const rows = await this.executor.rows<RoleRow>(sql`
      select roles.id, roles.name, roles.description, permissions.code
      from roles
      left join role_permissions on role_permissions.role_id = roles.id
      left join permissions on permissions.id = role_permissions.permission_id
      order by roles.name
    `);
    return toRoles(rows);
  }

  async listPermissions(): Promise<readonly PermissionRecord[]> {
    const rows = await this.executor.rows<PermissionRecord>(sql`
      select id, code, description from permissions order by code
    `);
    return rows;
  }

  async listUserRoles(userId: string): Promise<readonly RoleRecord[]> {
    const rows = await this.executor.rows<RoleRow>(sql`
      select roles.id, roles.name, roles.description, permissions.code
      from user_roles
      inner join roles on roles.id = user_roles.role_id
      left join role_permissions on role_permissions.role_id = roles.id
      left join permissions on permissions.id = role_permissions.permission_id
      where user_roles.user_id = ${userId}
      order by roles.name
    `);
    return toRoles(rows);
  }

  async assignRole(userId: string, roleId: string): Promise<AssignRoleResult> {
    const users = await this.executor.rows<{ id: string }>(
      sql`select id from users where id = ${userId}`,
    );
    if (users.length === 0) return 'user-not-found';
    const roles = await this.executor.rows<{ id: string }>(
      sql`select id from roles where id = ${roleId}`,
    );
    if (roles.length === 0) return 'role-not-found';
    const existing = await this.executor.rows<{ user_id: string }>(sql`
      select user_id from user_roles where user_id = ${userId} and role_id = ${roleId}
    `);
    if (existing.length > 0) return 'already-assigned';
    await this.executor.run(sql`
      insert into user_roles (user_id, role_id) values (${userId}, ${roleId})
    `);
    return 'assigned';
  }

  async revokeRole(userId: string, roleId: string): Promise<boolean> {
    const existing = await this.executor.rows<{ user_id: string }>(sql`
      select user_id from user_roles where user_id = ${userId} and role_id = ${roleId}
    `);
    if (existing.length === 0) return false;
    await this.executor.run(sql`
      delete from user_roles where user_id = ${userId} and role_id = ${roleId}
    `);
    return true;
  }
}

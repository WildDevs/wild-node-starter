/**
 * RBAC management port: roles, permissions and user-role assignments.
 * Read and assignment operations only; role CRUD follows separately.
 */

export interface RoleRecord {
  readonly id: string;
  readonly name: string;
  readonly description: string | null;
  readonly permissions: readonly string[];
}

export interface PermissionRecord {
  readonly id: string;
  readonly code: string;
  readonly description: string | null;
}

export type AssignRoleResult =
  | 'assigned'
  | 'already-assigned'
  | 'user-not-found'
  | 'role-not-found';

export interface RbacRepository {
  listRoles(): Promise<readonly RoleRecord[]>;
  listPermissions(): Promise<readonly PermissionRecord[]>;
  listUserRoles(userId: string): Promise<readonly RoleRecord[]>;
  assignRole(userId: string, roleId: string): Promise<AssignRoleResult>;
  revokeRole(userId: string, roleId: string): Promise<boolean>;
}

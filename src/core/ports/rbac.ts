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
  createRole(input: {
    id: string;
    name: string;
    description: string | null;
    permissionCodes: readonly string[];
  }): Promise<void>;
  updateRole(input: {
    id: string;
    description: string | null;
    permissionCodes?: readonly string[];
  }): Promise<RoleRecord | null>;
  deleteRole(id: string): Promise<boolean>;
  assignRole(userId: string, roleId: string): Promise<AssignRoleResult>;
  revokeRole(userId: string, roleId: string): Promise<boolean>;
}

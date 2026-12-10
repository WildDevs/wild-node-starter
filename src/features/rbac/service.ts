import { AppError } from '../../core/errors.js';
import { uuidv7 } from 'uuidv7';
import type { Logger } from '../../core/logger.js';
import type {
  AssignRoleResult,
  PermissionRecord,
  RbacRepository,
  RoleRecord,
} from '../../core/ports/rbac.js';
import type { AuditService } from '../audit/service.js';
import type { UsersRepository } from '../users/users.repository.js';

/**
 * RBAC management service: existence checks, audit events and error mapping.
 * The repository stays persistence-specific; this layer owns the rules.
 */

export interface RbacService {
  listRoles(): Promise<readonly RoleRecord[]>;
  listPermissions(): Promise<readonly PermissionRecord[]>;
  listUserRoles(userId: string): Promise<readonly RoleRecord[]>;
  createRole(input: {
    actorId: string;
    name: string;
    description: string | null;
    permissions: readonly string[];
    meta: AuditMeta;
  }): Promise<RoleRecord>;
  updateRole(input: {
    actorId: string;
    roleId: string;
    description: string | null;
    permissions: readonly string[] | undefined;
    meta: AuditMeta;
  }): Promise<RoleRecord>;
  deleteRole(input: { actorId: string; roleId: string; meta: AuditMeta }): Promise<void>;
  assignRole(input: {
    actorId: string;
    userId: string;
    roleId: string;
    meta: AuditMeta;
  }): Promise<readonly RoleRecord[]>;
  revokeRole(input: {
    actorId: string;
    userId: string;
    roleId: string;
    meta: AuditMeta;
  }): Promise<void>;
}

export interface AuditMeta {
  readonly requestId: string;
  readonly ip: string;
  readonly userAgent: string | null;
}

export interface RbacServiceOptions {
  readonly repository: RbacRepository;
  readonly users: UsersRepository;
  readonly audit?: AuditService | undefined;
  readonly logger: Logger;
}

export function createRbacService(options: RbacServiceOptions): RbacService {
  async function requireUser(userId: string): Promise<void> {
    const user = await options.users.findById(userId);
    if (user === null) throw AppError.notFound('User does not exist.');
  }

  async function rolesOf(userId: string): Promise<readonly RoleRecord[]> {
    await requireUser(userId);
    return options.repository.listUserRoles(userId);
  }

  async function record(input: {
    actorId: string;
    action: 'role.assigned' | 'role.revoked' | 'role.created' | 'role.updated' | 'role.deleted';
    userId?: string;
    roleId: string;
    outcome: 'success' | 'failure';
    reason?: string;
    meta: { requestId: string; ip: string; userAgent: string | null };
  }): Promise<void> {
    await options.audit?.record({
      actorId: input.actorId,
      actorType: 'user',
      action: input.action,
      ...(input.userId === undefined
        ? {}
        : { targetType: 'user', targetId: input.userId }),
      outcome: input.outcome,
      ...(input.reason === undefined ? {} : { reason: input.reason }),
      requestId: input.meta.requestId,
      ip: input.meta.ip,
      userAgent: input.meta.userAgent,
      metadata: { roleId: input.roleId },
    });
  }

  async function validatePermissions(codes: readonly string[]): Promise<void> {
    const known = new Set((await options.repository.listPermissions()).map((entry) => entry.code));
    const unknown = codes.filter((code) => !known.has(code));
    if (unknown.length > 0) {
      throw AppError.validation(`Unknown permissions: ${unknown.join(', ')}`);
    }
  }

  async function findRole(roleId: string): Promise<RoleRecord> {
    const role = (await options.repository.listRoles()).find((entry) => entry.id === roleId);
    if (role === undefined) throw AppError.notFound('Role does not exist.');
    return role;
  }

  return {
    listRoles: () => options.repository.listRoles(),
    listPermissions: () => options.repository.listPermissions(),
    listUserRoles: rolesOf,

    async createRole(input) {
      const name = input.name.trim();
      if (!/^[a-z][a-z0-9_-]{2,63}$/.test(name)) {
        throw AppError.validation(
          'Role name must be 3-64 characters: lowercase letters, digits, dash or underscore.',
        );
      }
      const duplicate = (await options.repository.listRoles()).some((role) => role.name === name);
      if (duplicate) throw AppError.conflict('A role with this name already exists.');
      await validatePermissions(input.permissions);
      const roleId = uuidv7();
      await options.repository.createRole({
        id: roleId,
        name,
        description: input.description,
        permissionCodes: input.permissions,
      });
      await record({ ...input, action: 'role.created', roleId, outcome: 'success' });
      return findRole(roleId);
    },

    async updateRole(input) {
      const role = await findRole(input.roleId);
      if (role.name === 'admin') throw AppError.forbidden('The admin role is a system role.');
      if (input.permissions !== undefined) await validatePermissions(input.permissions);
      const updated = await options.repository.updateRole({
        id: input.roleId,
        description: input.description,
        ...(input.permissions === undefined ? {} : { permissionCodes: input.permissions }),
      });
      if (updated === null) throw AppError.notFound('Role does not exist.');
      await record({ ...input, action: 'role.updated', outcome: 'success' });
      return updated;
    },

    async deleteRole(input) {
      const role = await findRole(input.roleId);
      if (role.name === 'admin') throw AppError.forbidden('The admin role is a system role.');
      const deleted = await options.repository.deleteRole(input.roleId);
      if (!deleted) throw AppError.notFound('Role does not exist.');
      await record({ ...input, action: 'role.deleted', outcome: 'success' });
    },

    async assignRole(input) {
      const result: AssignRoleResult = await options.repository.assignRole(
        input.userId,
        input.roleId,
      );
      if (result === 'user-not-found') {
        await record({ ...input, action: 'role.assigned', outcome: 'failure', reason: 'user not found' });
        throw AppError.notFound('User does not exist.');
      }
      if (result === 'role-not-found') {
        await record({ ...input, action: 'role.assigned', outcome: 'failure', reason: 'role not found' });
        throw AppError.notFound('Role does not exist.');
      }
      await record({ ...input, action: 'role.assigned', outcome: 'success' });
      return rolesOf(input.userId);
    },

    async revokeRole(input) {
      const revoked = await options.repository.revokeRole(input.userId, input.roleId);
      if (!revoked) {
        await record({ ...input, action: 'role.revoked', outcome: 'failure', reason: 'assignment not found' });
        throw AppError.notFound('Role assignment does not exist.');
      }
      await record({ ...input, action: 'role.revoked', outcome: 'success' });
    },
  };
}

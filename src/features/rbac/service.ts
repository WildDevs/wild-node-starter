import { AppError } from '../../core/errors.js';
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
  assignRole(input: {
    actorId: string;
    userId: string;
    roleId: string;
    meta: { requestId: string; ip: string; userAgent: string | null };
  }): Promise<readonly RoleRecord[]>;
  revokeRole(input: {
    actorId: string;
    userId: string;
    roleId: string;
    meta: { requestId: string; ip: string; userAgent: string | null };
  }): Promise<void>;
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
    action: 'role.assigned' | 'role.revoked';
    userId: string;
    roleId: string;
    outcome: 'success' | 'failure';
    reason?: string;
    meta: { requestId: string; ip: string; userAgent: string | null };
  }): Promise<void> {
    await options.audit?.record({
      actorId: input.actorId,
      actorType: 'user',
      action: input.action,
      targetType: 'user',
      targetId: input.userId,
      outcome: input.outcome,
      ...(input.reason === undefined ? {} : { reason: input.reason }),
      requestId: input.meta.requestId,
      ip: input.meta.ip,
      userAgent: input.meta.userAgent,
      metadata: { roleId: input.roleId },
    });
  }

  return {
    listRoles: () => options.repository.listRoles(),
    listPermissions: () => options.repository.listPermissions(),
    listUserRoles: rolesOf,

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

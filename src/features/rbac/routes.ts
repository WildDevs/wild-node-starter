import { requirePrincipal, type AuthPort } from '../../core/auth.js';
import { defineRoute, type RouteDefinition } from '../../core/ports/http.js';
import { requestAuditMeta } from '../audit/request-meta.js';
import type { RbacService } from './service.js';

/**
 * RBAC management API: role and permission catalogs, plus user-role
 * assignment. Reads require users:read for a user's roles; catalog and
 * mutations require roles:manage. Every mutation is audited.
 */

const userParams = {
  type: 'object',
  required: ['id'],
  additionalProperties: false,
  properties: { id: { type: 'string', minLength: 1, maxLength: 64 } },
} as const;

const userRoleParams = {
  type: 'object',
  required: ['id', 'roleId'],
  additionalProperties: false,
  properties: {
    id: { type: 'string', minLength: 1, maxLength: 64 },
    roleId: { type: 'string', minLength: 1, maxLength: 64 },
  },
} as const;

const roleParams = {
  type: 'object',
  required: ['id'],
  additionalProperties: false,
  properties: { id: { type: 'string', minLength: 1, maxLength: 64 } },
} as const;

const createRoleBody = {
  type: 'object',
  required: ['name'],
  additionalProperties: false,
  properties: {
    name: { type: 'string', minLength: 3, maxLength: 64 },
    description: { type: ['string', 'null'], maxLength: 255 },
    permissions: { type: 'array', items: { type: 'string' }, maxItems: 100, default: [] },
  },
} as const;

const updateRoleBody = {
  type: 'object',
  required: ['description'],
  additionalProperties: false,
  properties: {
    description: { type: ['string', 'null'], maxLength: 255 },
    permissions: { type: 'array', items: { type: 'string' }, maxItems: 100 },
  },
} as const;

export function rbacRoutes(deps: {
  readonly service: RbacService;
  readonly auth: AuthPort;
}): RouteDefinition[] {
  return [
    defineRoute({
      method: 'POST',
      path: '/api/v1/rbac/roles',
      schema: { body: createRoleBody },
      handler: async (request) => {
        const principal = await requirePrincipal(deps.auth, request, 'roles:manage');
        const body = request.body as {
          name: string;
          description?: string | null;
          permissions?: string[];
        };
        const role = await deps.service.createRole({
          actorId: principal.id,
          name: body.name,
          description: body.description ?? null,
          permissions: body.permissions ?? [],
          meta: normalizeMeta(requestAuditMeta(request)),
        });
        return { status: 201, body: role };
      },
    }),
    defineRoute({
      method: 'PATCH',
      path: '/api/v1/rbac/roles/:id',
      schema: { params: roleParams, body: updateRoleBody },
      handler: async (request) => {
        const principal = await requirePrincipal(deps.auth, request, 'roles:manage');
        const body = request.body as { description: string | null; permissions?: string[] };
        const role = await deps.service.updateRole({
          actorId: principal.id,
          roleId: request.params.id ?? '',
          description: body.description,
          permissions: body.permissions,
          meta: normalizeMeta(requestAuditMeta(request)),
        });
        return { status: 200, body: role };
      },
    }),
    defineRoute({
      method: 'DELETE',
      path: '/api/v1/rbac/roles/:id',
      schema: { params: roleParams },
      handler: async (request) => {
        const principal = await requirePrincipal(deps.auth, request, 'roles:manage');
        await deps.service.deleteRole({
          actorId: principal.id,
          roleId: request.params.id ?? '',
          meta: normalizeMeta(requestAuditMeta(request)),
        });
        return { status: 204 };
      },
    }),
    defineRoute({
      method: 'GET',
      path: '/api/v1/rbac/roles',
      handler: async (request) => {
        await requirePrincipal(deps.auth, request, 'roles:manage');
        return { status: 200, body: { data: await deps.service.listRoles() } };
      },
    }),
    defineRoute({
      method: 'GET',
      path: '/api/v1/rbac/permissions',
      handler: async (request) => {
        await requirePrincipal(deps.auth, request, 'roles:manage');
        return { status: 200, body: { data: await deps.service.listPermissions() } };
      },
    }),
    defineRoute({
      method: 'GET',
      path: '/api/v1/users/:id/roles',
      schema: { params: userParams },
      handler: async (request) => {
        await requirePrincipal(deps.auth, request, 'users:read');
        return {
          status: 200,
          body: { data: await deps.service.listUserRoles(request.params.id ?? '') },
        };
      },
    }),
    defineRoute({
      method: 'PUT',
      path: '/api/v1/users/:id/roles/:roleId',
      schema: { params: userRoleParams },
      handler: async (request) => {
        const principal = await requirePrincipal(deps.auth, request, 'roles:manage');
        const roles = await deps.service.assignRole({
          actorId: principal.id,
          userId: request.params.id ?? '',
          roleId: request.params.roleId ?? '',
          meta: normalizeMeta(requestAuditMeta(request)),
        });
        return { status: 200, body: { data: roles } };
      },
    }),
    defineRoute({
      method: 'DELETE',
      path: '/api/v1/users/:id/roles/:roleId',
      schema: { params: userRoleParams },
      handler: async (request) => {
        const principal = await requirePrincipal(deps.auth, request, 'roles:manage');
        await deps.service.revokeRole({
          actorId: principal.id,
          userId: request.params.id ?? '',
          roleId: request.params.roleId ?? '',
          meta: normalizeMeta(requestAuditMeta(request)),
        });
        return { status: 204 };
      },
    }),
  ];
}

function normalizeMeta(meta: {
  requestId?: string | null;
  ip?: string | null;
  userAgent?: string | null;
}): { requestId: string; ip: string; userAgent: string | null } {
  return {
    requestId: meta.requestId ?? '',
    ip: meta.ip ?? '',
    userAgent: meta.userAgent ?? null,
  };
}

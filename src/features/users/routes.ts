import { defineRoute, type RouteDefinition } from '../../core/ports/http.js';
import { requirePrincipal, type AuthPort, type Principal } from '../../core/auth.js';
import { AppError } from '../../core/errors.js';
import type { AuditService } from '../audit/service.js';
import { requestAuditMeta } from '../audit/request-meta.js';

import type { UserRecord, UsersService } from './users.repository.js';
import {
  createUserBodySchema,
  listUsersQuerySchema,
  userIdParamsSchema,
  type CreateUserBody,
  type UserResponse,
} from './schemas.js';

/**
 * HTTP routes for the users feature. Handlers are framework-free; the HTTP
 * adapter validates requests and serializes responses.
 */

function toUserResponse(user: UserRecord): UserResponse {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    createdAt: user.createdAt.toISOString(),
  };
}

export function usersRoutes(deps: {
  service: UsersService;
  auth: AuthPort;
  audit?: AuditService;
}): RouteDefinition[] {
  async function authorize(
    request: Parameters<Parameters<typeof defineRoute>[0]['handler']>[0],
    permission: string,
  ): Promise<Principal> {
    try {
      return await requirePrincipal(deps.auth, request, permission);
    } catch (error) {
      if (error instanceof AppError && error.status === 403 && deps.audit !== undefined) {
        const principal = await deps.auth.authenticate(request);
        await deps.audit.record({
          actorId: principal?.id ?? null,
          actorType: principal === null ? 'anonymous' : 'user',
          action: 'authz.denied',
          outcome: 'denied',
          reason: permission,
          ...requestAuditMeta(request),
        });
      }
      throw error;
    }
  }

  return [
    defineRoute<CreateUserBody>({
      method: 'POST',
      path: '/api/v1/users',
      schema: { body: createUserBodySchema },
      handler: async (request) => {
        const principal = await authorize(request, 'users:write');
        const user = await deps.service.create(request.body);
        if (deps.audit !== undefined) {
          await deps.audit.record({
            actorId: principal.id,
            actorType: 'user',
            action: 'user.created',
            targetType: 'user',
            targetId: user.id,
            outcome: 'success',
            ...requestAuditMeta(request),
          });
        }
        return {
          status: 201,
          headers: { location: `/api/v1/users/${user.id}` },
          body: toUserResponse(user),
        };
      },
    }),
    defineRoute({
      method: 'GET',
      path: '/api/v1/users',
      schema: { query: listUsersQuerySchema },
      handler: async (request) => {
        await authorize(request, 'users:read');
        const page = await deps.service.list(request.query);
        return {
          status: 200,
          body: { data: page.data.map(toUserResponse), meta: page.meta },
        };
      },
    }),
    defineRoute({
      method: 'GET',
      path: '/api/v1/users/:id',
      schema: { params: userIdParamsSchema },
      handler: async (request) => {
        await authorize(request, 'users:read');
        const user = await deps.service.getById(request.params.id ?? '');
        return { status: 200, body: toUserResponse(user) };
      },
    }),
  ];
}

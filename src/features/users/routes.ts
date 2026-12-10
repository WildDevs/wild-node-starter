import { defineRoute, type RouteDefinition } from '../../core/ports/http.js';
import { requirePrincipal, type AuthPort } from '../../core/auth.js';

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
}): RouteDefinition[] {
  return [
    defineRoute<CreateUserBody>({
      method: 'POST',
      path: '/api/v1/users',
      schema: { body: createUserBodySchema },
      handler: async (request) => {
        await requirePrincipal(deps.auth, request, 'users:write');
        const user = await deps.service.create(request.body);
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
        await requirePrincipal(deps.auth, request, 'users:read');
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
        await requirePrincipal(deps.auth, request, 'users:read');
        const user = await deps.service.getById(request.params.id ?? '');
        return { status: 200, body: toUserResponse(user) };
      },
    }),
  ];
}

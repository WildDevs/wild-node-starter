import {
  requirePrincipal,
  type AuthPort,
  type Principal,
} from '../../core/auth.js';
import { parseCookies, serializeCookie, sessionCookieName } from '../../core/cookies.js';
import type { RateLimitOptions } from '../../core/security.js';
import { defineRoute, type RouteDefinition } from '../../core/ports/http.js';
import { loginBodySchema, type LoginBody, type PrincipalResponse } from './schemas.js';
import type { AuthService } from './service.js';

/**
 * Session routes: login, current principal, logout. The cookie is HttpOnly,
 * SameSite=Lax and Secure in production.
 */

function toPrincipalResponse(principal: Principal): PrincipalResponse {
  return {
    id: principal.id,
    roles: principal.roles,
    permissions: principal.permissions,
  };
}

export function authRoutes(deps: {
  readonly service: AuthService;
  readonly auth: AuthPort;
  readonly environment: 'development' | 'test' | 'production';
  readonly sessionTtlHours: number;
  readonly loginRateLimit: RateLimitOptions;
}): RouteDefinition[] {
  const cookie = sessionCookieName();

  return [
    defineRoute<LoginBody>({
      method: 'POST',
      path: '/api/v1/auth/login',
      schema: { body: loginBodySchema },
      rateLimit: deps.loginRateLimit,
      handler: async (request) => {
        const result = await deps.service.login(request.body.email, request.body.password);
        return {
          status: 200,
          headers: {
            'set-cookie': serializeCookie(cookie, result.token, {
              secure: deps.environment === 'production',
              sameSite: 'Lax',
              path: '/',
              maxAgeSeconds: deps.sessionTtlHours * 3600,
            }),
          },
          body: { principal: toPrincipalResponse(result.principal) },
        };
      },
    }),
    defineRoute({
      method: 'GET',
      path: '/api/v1/auth/me',
      handler: async (request) => {
        const principal = await requirePrincipal(deps.auth, request);
        return { status: 200, body: { principal: toPrincipalResponse(principal) } };
      },
    }),
    defineRoute({
      method: 'DELETE',
      path: '/api/v1/auth/session',
      handler: async (request) => {
        const token = parseCookies(request.headers.cookie)[cookie];
        if (token !== undefined) await deps.service.logout(token);
        return {
          status: 204,
          headers: {
            'set-cookie': serializeCookie(cookie, '', {
              secure: deps.environment === 'production',
              sameSite: 'Lax',
              path: '/',
              maxAgeSeconds: 0,
            }),
          },
        };
      },
    }),
  ];
}

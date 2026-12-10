import {
  requirePrincipal,
  type AuthPort,
  type Principal,
} from '../../core/auth.js';
import { parseCookies, serializeCookie, sessionCookieName } from '../../core/cookies.js';
import { defineRoute, type RouteDefinition } from '../../core/ports/http.js';
import type { RateLimitOptions } from '../../core/security.js';
import {
  CSRF_COOKIE,
  csrfForSession,
  newCsrfToken,
  signChallenge,
} from '../../core/csrf.js';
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
  readonly csrfSecret: string;
}): RouteDefinition[] {
  const cookie = sessionCookieName();

  return [
    defineRoute({
      method: 'GET',
      path: '/api/v1/auth/csrf',
      handler: () => {
        const token = newCsrfToken();
        return {
          status: 200,
          headers: {
            'set-cookie': serializeCookie(CSRF_COOKIE, signChallenge(deps.csrfSecret, token), {
              secure: deps.environment === 'production',
              sameSite: 'Lax',
              path: '/',
              maxAgeSeconds: deps.sessionTtlHours * 3600,
            }),
            'x-csrf-token': token,
          },
          body: { csrfToken: token },
        };
      },
    }),
    defineRoute<LoginBody>({
      method: 'POST',
      path: '/api/v1/auth/login',
      schema: { body: loginBodySchema },
      rateLimit: deps.loginRateLimit,
      handler: async (request) => {
        const result = await deps.service.login(request.body.email, request.body.password);
        const csrfToken = csrfForSession(deps.csrfSecret, result.token);
        return {
          status: 200,
          headers: {
            'set-cookie': serializeCookie(cookie, result.token, {
              secure: deps.environment === 'production',
              sameSite: 'Lax',
              path: '/',
              maxAgeSeconds: deps.sessionTtlHours * 3600,
            }),
            'x-csrf-token': csrfToken,
          },
          body: { principal: toPrincipalResponse(result.principal), csrfToken },
        };
      },
    }),
    defineRoute({
      method: 'GET',
      path: '/api/v1/auth/me',
      handler: async (request) => {
        const principal = await requirePrincipal(deps.auth, request);
        const sessionToken = parseCookies(request.headers.cookie)[cookie] ?? '';
        return {
          status: 200,
          body: {
            principal: toPrincipalResponse(principal),
            csrfToken: csrfForSession(deps.csrfSecret, sessionToken),
          },
        };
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

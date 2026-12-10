import {
  requirePrincipal,
  type AuthPort,
  type Principal,
} from '../../core/auth.js';
import { parseCookies, serializeCookie, sessionCookieName } from '../../core/cookies.js';
import { defineRoute, type RouteDefinition } from '../../core/ports/http.js';
import type { RateLimitOptions } from '../../core/security.js';
import type { AuditService } from '../audit/service.js';
import { requestAuditMeta } from '../audit/request-meta.js';
import { AppError } from '../../core/errors.js';
import { isLockedOut } from './lockout.js';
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
  readonly audit?: AuditService;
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
        let result;
        const meta = requestAuditMeta(request);
        if (
          deps.audit !== undefined &&
          typeof meta.ip === 'string' &&
          (await isLockedOut(deps.audit, request.body.email, meta.ip))
        ) {
          throw new AppError('RATE_LIMITED', {
            detail: 'Too many failed sign-in attempts; try again later.',
          });
        }
        try {
          result = await deps.service.login(request.body.email, request.body.password);
        } catch (error) {
          await deps.audit?.record({
            actorType: 'anonymous',
            action: 'auth.login',
            outcome: 'failure',
            reason: 'invalid credentials',
            targetType: 'email',
            targetId: request.body.email.trim().toLowerCase(),
            metadata: { email: request.body.email.trim().toLowerCase() },
            ...requestAuditMeta(request),
          });
          throw error;
        }
        const csrfToken = csrfForSession(deps.csrfSecret, result.token);
        await deps.audit?.record({
          actorId: result.principal.id,
          actorType: 'user',
          action: 'auth.login',
          outcome: 'success',
          targetType: 'email',
          targetId: request.body.email.trim().toLowerCase(),
          ...requestAuditMeta(request),
        });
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
        const principal = await deps.auth.authenticate(request);
        const token = parseCookies(request.headers.cookie)[cookie];
        if (token !== undefined) await deps.service.logout(token);
        await deps.audit?.record({
          actorId: principal?.id ?? null,
          actorType: principal === null ? 'anonymous' : 'user',
          action: 'auth.logout',
          outcome: 'success',
          ...requestAuditMeta(request),
        });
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
    defineRoute({
      method: 'GET',
      path: '/api/v1/auth/sessions',
      handler: async (request) => {
        const principal = await requirePrincipal(deps.auth, request);
        const sessions = await deps.service.listSessions(principal.id);
        return {
          status: 200,
          body: {
            data: sessions.map((session) => ({
              id: session.id,
              createdAt: session.createdAt.toISOString(),
              expiresAt: session.expiresAt.toISOString(),
            })),
          },
        };
      },
    }),
    defineRoute({
      method: 'DELETE',
      path: '/api/v1/auth/sessions',
      handler: async (request) => {
        const principal = await requirePrincipal(deps.auth, request);
        const keepCurrent = (request.query as { keepCurrent?: string }).keepCurrent !== 'false';
        const currentToken = parseCookies(request.headers.cookie)[cookie];
        const revoked = await deps.service.revokeSessions(
          principal.id,
          keepCurrent ? currentToken : undefined,
        );
        await deps.audit?.record({
          actorId: principal.id,
          actorType: 'user',
          action: 'session.revoked_all',
          outcome: 'success',
          metadata: { revoked, keepCurrent },
          ...requestAuditMeta(request),
        });
        return {
          status: 200,
          headers: keepCurrent
            ? {}
            : {
                'set-cookie': serializeCookie(cookie, '', {
                  secure: deps.environment === 'production',
                  sameSite: 'Lax',
                  path: '/',
                  maxAgeSeconds: 0,
                }),
              },
          body: { revoked },
        };
      },
    }),
  ];
}

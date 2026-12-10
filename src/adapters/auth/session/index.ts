import type { AuthPort } from '../../../core/auth.js';
import { parseCookies, sessionCookieName } from '../../../core/cookies.js';
import type { AuthService } from '../../../features/auth/service.js';

/**
 * Session AuthPort: reads the opaque session cookie and resolves it through
 * the auth service. Permissions are attached to the principal at resolution.
 */

export interface SessionAuthOptions {
  readonly service: AuthService;
}

export function createSessionAuth(options: SessionAuthOptions): AuthPort {
  const cookie = sessionCookieName();

  const auth: AuthPort = {
    authenticate(request) {
      const token = parseCookies(request.headers.cookie)[cookie];
      if (token === undefined) return Promise.resolve(null);
      return options.service.resolve(token);
    },
    authorize(principal, permission): boolean {
      if (principal === null) return false;
      if (permission === undefined) return true;
      return principal.permissions.includes(permission);
    },
  };

  return auth;
}

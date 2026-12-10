import type { Logger } from './logger.js';
import type { HttpRequest } from './ports/http.js';

/**
 * Auth port. The core knows principals and permissions, never sessions or
 * cookies. The allow-all adapter keeps projects without RBAC working; the
 * RBAC feature pack replaces it.
 */

export interface Principal {
  readonly id: string;
  readonly roles: readonly string[];
  readonly permissions: readonly string[];
}

export const anonymousPrincipal: Principal = Object.freeze({
  id: 'anonymous',
  roles: Object.freeze([]),
  permissions: Object.freeze([]),
});

export interface AuthPort {
  authenticate(request: HttpRequest): Promise<Principal | null>;
  authorize(principal: Principal | null, permission?: string): boolean | Promise<boolean>;
}

export function createAllowAllAuth(options: {
  readonly logger: Logger;
  readonly environment: 'development' | 'test' | 'production';
}): AuthPort {
  let warned = false;

  return {
    authenticate(): Promise<Principal | null> {
      if (!warned && options.environment === 'production') {
        warned = true;
        options.logger.warn(
          'allow-all auth adapter active in production; requests are not authenticated. ' +
            'Enable the rbac feature pack for real deployments.',
        );
      }
      return Promise.resolve(anonymousPrincipal);
    },
    authorize(): boolean {
      return true;
    },
  };
}

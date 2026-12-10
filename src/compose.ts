import { createActiveHttpServer } from './adapters/http/active.js';
import type { ActiveView } from './adapters/view/active.js';
import type { AuthPort } from './core/auth.js';
import type { AppConfig } from './core/config/env.js';
import type { Logger } from './core/logger.js';
import { createMetrics, instrumentRoutes } from './core/metrics.js';
import { healthRoutes } from './core/health.js';
import type { DatabasePort } from './core/ports/db.js';
import type { HttpServer, RouteDefinition } from './core/ports/http.js';
import { securityOptions } from './core/security.js';
import { auditRoutes } from './features/audit/routes.js';
import type { AuditService } from './features/audit/service.js';
import { authRoutes } from './features/auth/routes.js';
import { metricsRoutes } from './features/metrics/routes.js';
import { createRbacService } from './features/rbac/service.js';
import { rbacRoutes } from './features/rbac/routes.js';
import type { RbacRepository } from './core/ports/rbac.js';
import type { AuthService } from './features/auth/service.js';
import { pagesRoutes } from './features/pages/routes.js';
import { usersRoutes } from './features/users/routes.js';
import { createUsersService } from './features/users/service.js';
import type { UsersRepository } from './features/users/users.repository.js';

/**
 * Composition point: the only module that decides which adapter runs. The
 * profile mount script rewrites this file when a different stack is chosen.
 */

export interface AppDependencies {
  readonly config: AppConfig;
  readonly logger: Logger;
  readonly db: DatabasePort;
  readonly users: UsersRepository;
  readonly auth: AuthPort;
  readonly authService?: AuthService | undefined;
  readonly audit?: AuditService | undefined;
  readonly rbac?: RbacRepository | undefined;
  readonly view?: ActiveView | undefined;
  readonly version?: string;
}

export interface App {
  readonly server: HttpServer;
}

/**
 * Route table, separated from the server so tooling (OpenAPI generation) can
 * inspect the API surface without starting a listener.
 */
export function buildRoutes(dependencies: AppDependencies): readonly RouteDefinition[] {
  const usersService = createUsersService(dependencies.users, dependencies.logger);
  const rbacService =
    dependencies.rbac === undefined
      ? undefined
      : createRbacService({
          repository: dependencies.rbac,
          users: dependencies.users,
          logger: dependencies.logger,
          ...(dependencies.audit === undefined ? {} : { audit: dependencies.audit }),
        });

  const metrics = createMetrics();
  const routes: RouteDefinition[] = [
    ...(dependencies.config.metricsToken === undefined
      ? []
      : metricsRoutes({
          registry: metrics.registry,
          token: dependencies.config.metricsToken,
        })),
    ...healthRoutes({ db: dependencies.db, version: dependencies.version ?? '0.1.0' }),
    ...usersRoutes({
      service: usersService,
      auth: dependencies.auth,
      ...(dependencies.audit === undefined ? {} : { audit: dependencies.audit }),
    }),
    ...(dependencies.view === undefined
      ? []
      : pagesRoutes({
          view: dependencies.view.port,
          brand: 'Wild Node Starter',
          engine: dependencies.view.engine,
        })),
    ...(dependencies.authService === undefined
      ? []
      : authRoutes({
          service: dependencies.authService,
          auth: dependencies.auth,
          environment: dependencies.config.environment,
          sessionTtlHours: dependencies.config.sessionTtlHours,
          loginRateLimit: securityOptions(dependencies.config).loginRateLimit,
          csrfSecret: dependencies.config.csrfSecret,
          ...(dependencies.audit === undefined ? {} : { audit: dependencies.audit }),
        })),
    ...(dependencies.audit === undefined
      ? []
      : auditRoutes({ service: dependencies.audit, auth: dependencies.auth })),
    ...(rbacService === undefined ? [] : rbacRoutes({ service: rbacService, auth: dependencies.auth })),
  ];
  return instrumentRoutes(routes, metrics);
}

export function createApp(dependencies: AppDependencies): App {
  const routes = buildRoutes(dependencies);

  const server = createActiveHttpServer({
    host: dependencies.config.host,
    port: dependencies.config.port,
    routes,
    logger: dependencies.logger,
    environment: dependencies.config.environment,
    security: securityOptions(dependencies.config),
  });

  return { server };
}

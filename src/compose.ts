import { createHttpServer } from './adapters/http/fastify/index.js';
import type { AuthPort } from './core/auth.js';
import type { AppConfig } from './core/config/env.js';
import type { Logger } from './core/logger.js';
import { healthRoutes } from './core/health.js';
import type { DatabasePort } from './core/ports/db.js';
import type { HttpServer } from './core/ports/http.js';
import { authRoutes } from './features/auth/routes.js';
import type { AuthService } from './features/auth/service.js';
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
  readonly version?: string;
}

export interface App {
  readonly server: HttpServer;
}

export function createApp(dependencies: AppDependencies): App {
  const version = dependencies.version ?? '0.1.0';
  const usersService = createUsersService(dependencies.users, dependencies.logger);

  const routes = [
    ...healthRoutes({ db: dependencies.db, version }),
    ...usersRoutes({ service: usersService, auth: dependencies.auth }),
    ...(dependencies.authService === undefined
      ? []
      : authRoutes({
          service: dependencies.authService,
          auth: dependencies.auth,
          environment: dependencies.config.environment,
          sessionTtlHours: dependencies.config.sessionTtlHours,
        })),
  ];

  const server = createHttpServer({
    host: dependencies.config.host,
    port: dependencies.config.port,
    routes,
    logger: dependencies.logger,
    environment: dependencies.config.environment,
  });

  return { server };
}

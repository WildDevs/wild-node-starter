import type { DatabasePort } from './ports/db.js';
import { defineRoute, type RouteDefinition } from './ports/http.js';

/**
 * Liveness and readiness endpoints. They sit outside the API prefix on
 * purpose: probes are infrastructure, not product surface.
 */

export interface HealthDependencies {
  readonly db: DatabasePort;
  readonly version: string;
  readonly uptimeSeconds?: () => number;
}

export function healthRoutes(deps: HealthDependencies): RouteDefinition[] {
  const uptime = deps.uptimeSeconds ?? (() => Math.round(process.uptime()));

  return [
    defineRoute({
      method: 'GET',
      path: '/healthz',
      handler: () => ({
        status: 200,
        body: { status: 'ok', version: deps.version, uptimeSeconds: uptime() },
      }),
    }),
    defineRoute({
      method: 'GET',
      path: '/readyz',
      handler: async () => {
        try {
          await deps.db.ping();
          return { status: 200, body: { status: 'ready', checks: { database: 'up' } } };
        } catch {
          return { status: 503, body: { status: 'unavailable', checks: { database: 'down' } } };
        }
      },
    }),
  ];
}

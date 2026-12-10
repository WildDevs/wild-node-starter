import { timingSafeEqual } from 'node:crypto';

import { AppError } from '../../core/errors.js';
import type { RouteDefinition } from '../../core/ports/http.js';
import { defineRoute } from '../../core/ports/http.js';

/**
 * Metrics endpoint, enabled only when METRICS_TOKEN is configured. It requires
 * an exact bearer token and always answers with the Prometheus text format.
 * Keep the endpoint behind the reverse proxy or on an internal interface.
 */

function tokenMatches(actual: string | string[] | undefined, expected: string): boolean {
  if (actual === undefined || Array.isArray(actual)) return false;
  const prefix = 'Bearer ';
  if (!actual.startsWith(prefix)) return false;
  const provided = Buffer.from(actual.slice(prefix.length));
  const wanted = Buffer.from(expected);
  return provided.length === wanted.length && timingSafeEqual(provided, wanted);
}

export function metricsRoutes(deps: {
  readonly registry: { metrics(): Promise<string> };
  readonly token: string;
}): readonly RouteDefinition[] {
  return [
    defineRoute({
      method: 'GET',
      path: '/metrics',
      handler: async (request) => {
        if (!tokenMatches(request.headers.authorization, deps.token)) {
          throw AppError.unauthorized('A valid metrics bearer token is required.');
        }
        return {
          status: 200,
          headers: { 'content-type': 'text/plain; version=0.0.4; charset=utf-8' },
          body: await deps.registry.metrics(),
        };
      },
    }),
  ];
}

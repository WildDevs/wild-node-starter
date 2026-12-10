import { Counter, Histogram, Registry, collectDefaultMetrics } from 'prom-client';

import type { RouteDefinition } from './ports/http.js';
import { AppError } from './errors.js';

/**
 * Prometheus metrics and adapter-agnostic route instrumentation. Wrapping the
 * typed route definitions keeps Fastify and Express on the same metric names
 * and labels, without framework-specific hooks.
 */

export interface AppMetrics {
  readonly registry: Registry;
  readonly httpRequests: Counter<'method' | 'route' | 'status'>;
  readonly httpDuration: Histogram<'method' | 'route'>;
}

export function createMetrics(): AppMetrics {
  const registry = new Registry();
  registry.setDefaultLabels({ app: 'wild-node-starter' });
  collectDefaultMetrics({ register: registry, prefix: 'wild_node_' });

  const httpRequests = new Counter({
    name: 'wild_node_http_requests_total',
    help: 'Total HTTP requests by method, route and status',
    labelNames: ['method', 'route', 'status'],
    registers: [registry],
  });
  const httpDuration = new Histogram({
    name: 'wild_node_http_request_duration_seconds',
    help: 'HTTP request duration in seconds by method and route',
    labelNames: ['method', 'route'],
    buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5],
    registers: [registry],
  });

  return { registry, httpRequests, httpDuration };
}

export function instrumentRoutes(
  routes: readonly RouteDefinition[],
  metrics: AppMetrics,
): readonly RouteDefinition[] {
  return routes.map((route) => ({
    ...route,
    handler: async (request) => {
      const labels = { method: route.method, route: route.path };
      const end = metrics.httpDuration.startTimer(labels);
      try {
        const result = await route.handler(request);
        const status = String(result.status);
        metrics.httpRequests.inc({ ...labels, status });
        end();
        return result;
      } catch (error) {
        const status = String(error instanceof AppError ? error.status : 500);
        metrics.httpRequests.inc({ ...labels, status });
        end();
        throw error;
      }
    },
  }));
}

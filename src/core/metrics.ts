import { collectDefaultMetrics, Registry } from 'prom-client';

/**
 * Prometheus registry. Default process metrics are collected with a stable
 * prefix; HTTP and domain counters can be registered against the same registry.
 */

export function createMetricsRegistry(): Registry {
  const registry = new Registry();
  registry.setDefaultLabels({ app: 'wild-node-starter' });
  collectDefaultMetrics({ register: registry, prefix: 'wild_node_' });
  return registry;
}

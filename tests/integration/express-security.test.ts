import { describe, expect, it } from 'vitest';

import { createExpressServer } from '../../src/adapters/http/express/index.js';
import { loadConfig } from '../../src/core/config/env.js';
import { createLogger } from '../../src/core/logger.js';
import type { RouteDefinition } from '../../src/core/ports/http.js';
import { securityOptions } from '../../src/core/security.js';

/**
 * Express-specific security parity checks. The mount script prunes this file
 * for Fastify profiles; the adapter-agnostic baseline lives in
 * security.test.ts and runs against whichever adapter is mounted.
 */

const ALLOWED = 'https://app.example';

function buildExpress(corsOrigins: string) {
  const config = loadConfig({
    NODE_ENV: 'test',
    HOST: '127.0.0.1',
    PORT: '3998',
    LOG_LEVEL: 'silent',
    AUTH_MODE: 'allow-all',
    SESSION_TTL_HOURS: '12',
    DATABASE_DIALECT: 'sqlite',
    SQLITE_PATH: ':memory:',
    CORS_ORIGINS: corsOrigins,
  });
  const logger = createLogger({ level: 'silent', environment: 'test' });
  const routes: RouteDefinition[] = [
    {
      method: 'GET',
      path: '/ping',
      handler: () => ({ status: 200, body: { ok: true } }),
    },
    {
      method: 'POST',
      path: '/ping',
      handler: () => ({ status: 200, body: { ok: true } }),
    },
  ];
  return createExpressServer({
    host: config.host,
    port: config.port,
    routes,
    logger,
    environment: 'test',
    security: securityOptions(config),
  });
}

describe('security baseline (express adapter)', () => {
  it('sends the same hardened header set', async () => {
    const server = buildExpress(ALLOWED);
    try {
      const response = await server.inject({ method: 'GET', url: '/ping' });
      expect(response.status).toBe(200);
      expect(response.headers['x-content-type-options']).toBe('nosniff');
      expect(response.headers['x-frame-options']).toBe('DENY');
      expect(response.headers['referrer-policy']).toBe('no-referrer');
      expect(response.headers['permissions-policy']).toContain('camera=()');
      expect(response.headers['content-security-policy']).toContain("default-src 'self'");
      expect(response.headers['content-security-policy']).toContain("script-src 'none'");
      expect(response.headers['content-security-policy']).not.toContain('unsafe-inline');
      expect(response.headers['content-security-policy-report-only']).toBeUndefined();
      expect(response.headers['strict-transport-security']).toBeUndefined();
      expect(response.headers['x-powered-by']).toBeUndefined();
    } finally {
      await server.stop();
    }
  });

  it('blocks cross-origin writes and sets CORS for allowlisted origins', async () => {
    const server = buildExpress(ALLOWED);
    try {
      const blocked = await server.inject({
        method: 'POST',
        url: '/ping',
        headers: { origin: 'https://evil.example' },
      });
      expect(blocked.status).toBe(403);
      expect(blocked.headers['content-type']).toContain('application/problem+json');

      const allowed = await server.inject({
        method: 'POST',
        url: '/ping',
        headers: { origin: ALLOWED },
      });
      expect(allowed.status).toBe(200);
      expect(allowed.headers['access-control-allow-origin']).toBe(ALLOWED);
    } finally {
      await server.stop();
    }
  });
});

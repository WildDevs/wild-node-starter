import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { SequelizeDatabase } from '../../src/adapters/db/sequelize/index.js';
import { SequelizeUsersRepository } from '../../src/adapters/db/sequelize/repositories/users.js';
import { createExpressServer } from '../../src/adapters/http/express/index.js';
import { createEjsViewEngine } from '../../src/adapters/view/ejs/index.js';
import { buildRoutes } from '../../src/compose.js';
import { createAllowAllAuth } from '../../src/core/auth.js';
import { loadConfig } from '../../src/core/config/env.js';
import { securityOptions } from '../../src/core/security.js';
import { createLogger } from '../../src/core/logger.js';

/**
 * Conformance for the Express 5 adapter: health, validation, CRUD, problem
 * details and HTML views through the same route table the Fastify build uses.
 */

async function buildExpressApp() {
  const config = loadConfig({
    NODE_ENV: 'test',
    HOST: '127.0.0.1',
    PORT: '3000',
    LOG_LEVEL: 'silent',
    AUTH_MODE: 'allow-all',
    SESSION_TTL_HOURS: '12',
    VIEWS_DIR: './views',
    DATABASE_DIALECT: 'sqlite',
    SQLITE_PATH: ':memory:',
    CORS_ORIGINS: '',
  });
  const logger = createLogger({ level: 'silent', environment: 'test' });
  const db = new SequelizeDatabase({ config: config.database, logger, environment: 'test' });
  await db.connect();
  await db.migrate();

  const users = new SequelizeUsersRepository(db.userModel);
  const auth = createAllowAllAuth({ logger, environment: 'test' });
  const view = { engine: 'ejs', port: createEjsViewEngine({ viewsDir: path.resolve('views/ejs') }) };
  const routes = buildRoutes({ config, logger, db, users, auth, view });
  const server = createExpressServer({
    host: config.host,
    port: 3999,
    routes,
    logger,
    environment: 'test',
    security: securityOptions(config),
  });

  return { db, server };
}

describe('express adapter', () => {
  it('serves health, CRUD with validation and problem+json', async () => {
    const { db, server } = await buildExpressApp();
    try {
      const health = await server.inject({ method: 'GET', url: '/healthz' });
      expect(health.status).toBe(200);
      expect(health.json<{ status: string }>().status).toBe('ok');

      const created = await server.inject({
        method: 'POST',
        url: '/api/v1/users',
        payload: { email: 'Express@Example.com', name: 'Express User' },
      });
      expect(created.status).toBe(201);
      expect(created.headers['location']).toMatch(/^\/api\/v1\/users\//);
      const body = created.json<{ email: string }>();
      expect(body.email).toBe('express@example.com');

      const invalid = await server.inject({
        method: 'POST',
        url: '/api/v1/users',
        payload: { email: 'not-an-email', name: '' },
      });
      expect(invalid.status).toBe(400);
      expect(invalid.headers['content-type']).toContain('application/problem+json');

      const list = await server.inject({ method: 'GET', url: '/api/v1/users?page=1&pageSize=5' });
      expect(list.status).toBe(200);
      expect(list.json<{ meta: { pageSize: number } }>().meta.pageSize).toBe(5);

      const missing = await server.inject({ method: 'GET', url: '/api/v1/users/does-not-exist' });
      expect(missing.status).toBe(404);
      expect(missing.headers['content-type']).toContain('application/problem+json');
    } finally {
      await db.close();
    }
  });

  it('renders the HTML demo through the view port', async () => {
    const { db, server } = await buildExpressApp();
    try {
      const home = await server.inject({ method: 'GET', url: '/' });
      expect(home.status).toBe(200);
      expect(home.headers['content-type']).toContain('text/html');
      expect(home.body).toContain('<header');
      expect(home.body).toContain('<footer');
    } finally {
      await db.close();
    }
  });
});

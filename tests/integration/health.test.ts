import { describe, expect, it } from 'vitest';

import { createTestApp } from '../helpers/test-app.js';

describe('health endpoints', () => {
  it('reports liveness', async () => {
    const { db, server } = await createTestApp();
    try {
      const response = await server.inject({ method: 'GET', url: '/healthz' });
      expect(response.status).toBe(200);
      expect(response.json()).toMatchObject({ status: 'ok' });
    } finally {
      await db.close();
    }
  });

  it('reports readiness while the database answers', async () => {
    const { db, server } = await createTestApp();
    try {
      const response = await server.inject({ method: 'GET', url: '/readyz' });
      expect(response.status).toBe(200);
      expect(response.json()).toMatchObject({ status: 'ready', checks: { database: 'up' } });
    } finally {
      await db.close();
    }
  });

  it('reports unavailable after the database connection is closed', async () => {
    const { db, server } = await createTestApp();
    await db.close();

    const response = await server.inject({ method: 'GET', url: '/readyz' });
    expect(response.status).toBe(503);
    expect(response.json()).toMatchObject({
      status: 'unavailable',
      checks: { database: 'down' },
    });
  });

  it('answers unknown routes with a problem document', async () => {
    const { db, server } = await createTestApp();
    try {
      const response = await server.inject({ method: 'GET', url: '/does-not-exist' });
      expect(response.status).toBe(404);
      expect(response.headers['content-type']).toContain('application/problem+json');
      expect(response.json()).toMatchObject({ code: 'NOT_FOUND', status: 404 });
    } finally {
      await db.close();
    }
  });
});

import { afterEach, describe, expect, it } from 'vitest';

import { createTestApp } from '../helpers/test-app.js';

const TOKEN = 'metrics-test-token-123456';

afterEach(() => {
  delete process.env['METRICS_TOKEN'];
});

describe('metrics endpoint', () => {
  it('is absent when METRICS_TOKEN is not configured', async () => {
    const app = await createTestApp();
    try {
      const response = await app.server.inject({ method: 'GET', url: '/metrics' });
      expect(response.status).toBe(404);
    } finally {
      await app.db.close();
    }
  });

  it('requires the bearer token and returns prometheus text', async () => {
    process.env['METRICS_TOKEN'] = TOKEN;
    const app = await createTestApp({ env: { METRICS_TOKEN: TOKEN } });
    try {
      const denied = await app.server.inject({ method: 'GET', url: '/metrics' });
      expect(denied.status).toBe(401);

      const wrong = await app.server.inject({
        method: 'GET',
        url: '/metrics',
        headers: { authorization: 'Bearer wrong-token-000000' },
      });
      expect(wrong.status).toBe(401);

      const allowed = await app.server.inject({
        method: 'GET',
        url: '/metrics',
        headers: { authorization: `Bearer ${TOKEN}` },
      });
      expect(allowed.status).toBe(200);
      expect(allowed.headers['content-type']).toContain('text/plain');
      expect(allowed.body).toContain('wild_node_');

      await app.server.inject({ method: 'GET', url: '/healthz' });
      const withRequest = await app.server.inject({
        method: 'GET',
        url: '/metrics',
        headers: { authorization: `Bearer ${TOKEN}` },
      });
      expect(withRequest.body).toContain('wild_node_http_requests_total');
      expect(withRequest.body).toContain('route="/healthz"');
    } finally {
      await app.db.close();
    }
  });
});

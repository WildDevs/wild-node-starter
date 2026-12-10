import { describe, expect, it } from 'vitest';

import { createTestApp } from '../helpers/test-app.js';

/**
 * Security baseline against the active HTTP adapter (the mount script prunes
 * this test into the chosen stack). Cross-origin, header and rate-limit
 * behaviour must be identical on Fastify and Express.
 */

const ALLOWED = 'https://app.example';

function cookieNamed(setCookie: string | string[] | undefined, name: string): string {
  const values = Array.isArray(setCookie) ? setCookie : [setCookie ?? ''];
  for (const value of values) {
    if (value.startsWith(`${name}=`)) return value.split(';')[0] ?? value;
  }
  throw new Error(`cookie ${name} missing`);
}

describe('security baseline (active http adapter)', () => {
  it('sends the hardened header set without HSTS outside production', async () => {
    const app = await createTestApp();
    try {
      const response = await app.server.inject({ method: 'GET', url: '/healthz' });
      expect(response.status).toBe(200);
      expect(response.headers['x-content-type-options']).toBe('nosniff');
      expect(response.headers['x-frame-options']).toBe('DENY');
      expect(response.headers['referrer-policy']).toBe('no-referrer');
      expect(response.headers['permissions-policy']).toContain('camera=()');
      expect(response.headers['content-security-policy']).toContain("default-src 'self'");
      expect(response.headers['content-security-policy']).toContain("script-src 'none'");
      expect(response.headers['content-security-policy']).toContain("style-src 'self'");
      expect(response.headers['content-security-policy']).not.toContain('unsafe-inline');
      expect(response.headers['content-security-policy-report-only']).toBeUndefined();
      expect(response.headers['strict-transport-security']).toBeUndefined();
      expect(response.headers['x-powered-by']).toBeUndefined();
    } finally {
      await app.db.close();
    }
  });

  it('blocks cross-origin writes and allows the configured origin', async () => {
    const app = await createTestApp({ env: { CORS_ORIGINS: ALLOWED } });
    try {
      const payload = { email: 'security@example.com', name: 'Security' };
      const blocked = await app.server.inject({
        method: 'POST',
        url: '/api/v1/users',
        payload,
        headers: { origin: 'https://evil.example' },
      });
      expect(blocked.status).toBe(403);
      expect(blocked.headers['content-type']).toContain('application/problem+json');
      expect(blocked.json<{ status: number }>().status).toBe(403);

      const allowed = await app.server.inject({
        method: 'POST',
        url: '/api/v1/users',
        payload,
        headers: { origin: ALLOWED },
      });
      expect(allowed.status).toBe(201);
      expect(allowed.headers['access-control-allow-origin']).toBe(ALLOWED);
      expect(allowed.headers['access-control-allow-credentials']).toBe('true');
    } finally {
      await app.db.close();
    }
  });

  it('answers CORS preflight for allowlisted origins only', async () => {
    const app = await createTestApp({ env: { CORS_ORIGINS: ALLOWED } });
    try {
      const allowed = await app.server.inject({
        method: 'OPTIONS',
        url: '/api/v1/users',
        headers: {
          origin: ALLOWED,
          'access-control-request-method': 'POST',
          'access-control-request-headers': 'content-type',
        },
      });
      expect(allowed.status).toBeLessThan(300);
      expect(allowed.headers['access-control-allow-origin']).toBe(ALLOWED);

      const denied = await app.server.inject({
        method: 'OPTIONS',
        url: '/api/v1/users',
        headers: { origin: 'https://evil.example', 'access-control-request-method': 'POST' },
      });
      expect(denied.headers['access-control-allow-origin']).toBeUndefined();
    } finally {
      await app.db.close();
    }
  });

  it('rate limits login attempts per route', async () => {
    const app = await createTestApp({
      authMode: 'session',
      env: { LOGIN_RATE_LIMIT_MAX: '3', LOGIN_RATE_LIMIT_WINDOW_MS: '60000' },
    });
    try {
      await app.db.seed();
      const challenge = await app.server.inject({ method: 'GET', url: '/api/v1/auth/csrf' });
      const token = challenge.json<{ csrfToken: string }>().csrfToken;
      const cookie = cookieNamed(challenge.headers['set-cookie'], 'csrf');
      const statuses: number[] = [];
      for (let attempt = 0; attempt < 4; attempt += 1) {
        const response = await app.server.inject({
          method: 'POST',
          url: '/api/v1/auth/login',
          headers: { cookie, 'x-csrf-token': token },
          payload: { email: 'admin@example.com', password: 'wrong-password' },
        });
        statuses.push(response.status);
        if (attempt === 3) {
          expect(response.headers['content-type']).toContain('application/problem+json');
          expect(response.json<{ status: number }>().status).toBe(429);
        }
      }
      expect(statuses.slice(0, 3)).toEqual([401, 401, 401]);
      expect(statuses[3]).toBe(429);
    } finally {
      await app.db.close();
    }
  });

  it('requires signed challenge tokens and session-bound CSRF tokens', async () => {
    const app = await createTestApp({ authMode: 'session' });
    try {
      await app.db.seed();

      const missing = await app.server.inject({
        method: 'POST',
        url: '/api/v1/users',
        payload: { email: 'no-token@example.com', name: 'No Token' },
      });
      expect(missing.status).toBe(403);

      const challenge = await app.server.inject({ method: 'GET', url: '/api/v1/auth/csrf' });
      const challengeToken = challenge.json<{ csrfToken: string }>().csrfToken;
      const challengeCookie = cookieNamed(challenge.headers['set-cookie'], 'csrf');

      const login = await app.server.inject({
        method: 'POST',
        url: '/api/v1/auth/login',
        headers: { cookie: challengeCookie, 'x-csrf-token': challengeToken },
        payload: { email: 'admin@example.com', password: 'admin-dev-password' },
      });
      expect(login.status).toBe(200);
      const sessionToken = login.json<{ csrfToken: string }>().csrfToken;
      const sessionCookie = cookieNamed(login.headers['set-cookie'], 'sid');

      const stale = await app.server.inject({
        method: 'POST',
        url: '/api/v1/users',
        headers: { cookie: sessionCookie, 'x-csrf-token': challengeToken },
        payload: { email: 'stale@example.com', name: 'Stale' },
      });
      expect(stale.status).toBe(403);

      const crossSite = await app.server.inject({
        method: 'POST',
        url: '/api/v1/users',
        headers: {
          cookie: sessionCookie,
          'x-csrf-token': sessionToken,
          'sec-fetch-site': 'cross-site',
        },
        payload: { email: 'cross@example.com', name: 'Cross' },
      });
      expect(crossSite.status).toBe(403);

      const created = await app.server.inject({
        method: 'POST',
        url: '/api/v1/users',
        headers: { cookie: sessionCookie, 'x-csrf-token': sessionToken },
        payload: { email: 'bound@example.com', name: 'Bound' },
      });
      expect(created.status).toBe(201);

      const me = await app.server.inject({
        method: 'GET',
        url: '/api/v1/auth/me',
        headers: { cookie: sessionCookie },
      });
      expect(me.status).toBe(200);
      expect(me.json<{ csrfToken: string }>().csrfToken).toBe(sessionToken);
    } finally {
      await app.db.close();
    }
  });
});

import { describe, expect, it } from 'vitest';
import { uuidv7 } from 'uuidv7';

import { createTestApp, type TestApp } from '../helpers/test-app.js';

/**
 * End-to-end auth flows: login, cookie session, permission enforcement and
 * logout against the real HTTP adapter and an in-memory SQLite database.
 */

function cookieHeader(setCookie: string | string[] | undefined): string {
  const raw = Array.isArray(setCookie) ? setCookie[0] : setCookie;
  if (raw === undefined) throw new Error('set-cookie header missing');
  return raw.split(';')[0] ?? raw;
}

async function login(app: TestApp, email: string, password: string) {
  const response = await app.server.inject({
    method: 'POST',
    url: '/api/v1/auth/login',
    payload: { email, password },
  });
  return response;
}

describe('session auth integration', () => {
  it('logs in the seeded admin, reads /me and enforces permissions', async () => {
    const app = await createTestApp({ authMode: 'session' });
    try {
      const seeded = await app.db.seed();
      expect(seeded.applied).toContain('002-rbac-baseline');

      const loginResponse = await login(app, 'admin@example.com', 'admin-dev-password');
      expect(loginResponse.status).toBe(200);
      const body = loginResponse.json<{ principal: { roles: string[] } }>();
      expect(body.principal.roles).toContain('admin');

      const cookie = cookieHeader(loginResponse.headers['set-cookie']);

      const me = await app.server.inject({
        method: 'GET',
        url: '/api/v1/auth/me',
        headers: { cookie },
      });
      expect(me.status).toBe(200);
      expect(me.json<{ principal: { id: string } }>().principal.id.length).toBeGreaterThan(10);

      const created = await app.server.inject({
        method: 'POST',
        url: '/api/v1/users',
        headers: { cookie },
        payload: { email: 'new-user@example.com', name: 'New User' },
      });
      expect(created.status).toBe(201);

      const anonymousList = await app.server.inject({ method: 'GET', url: '/api/v1/users' });
      expect(anonymousList.status).toBe(401);
      expect(anonymousList.headers['content-type']).toContain('application/problem+json');
    } finally {
      await app.db.close();
    }
  });

  it('limits member permissions and invalidates the session on logout', async () => {
    const app = await createTestApp({ authMode: 'session' });
    try {
      await app.db.seed();
      const passwordHash = await app.hasher.hash('member-password');
      await app.authRepository.createUserWithRole({
        id: uuidv7(),
        email: 'member@example.com',
        name: 'Member',
        passwordHash,
        roleName: 'member',
      });

      const loginResponse = await login(app, 'member@example.com', 'member-password');
      expect(loginResponse.status).toBe(200);
      const cookie = cookieHeader(loginResponse.headers['set-cookie']);

      const list = await app.server.inject({
        method: 'GET',
        url: '/api/v1/users',
        headers: { cookie },
      });
      expect(list.status).toBe(200);

      const forbidden = await app.server.inject({
        method: 'POST',
        url: '/api/v1/users',
        headers: { cookie },
        payload: { email: 'blocked@example.com', name: 'Blocked' },
      });
      expect(forbidden.status).toBe(403);

      const logout = await app.server.inject({
        method: 'DELETE',
        url: '/api/v1/auth/session',
        headers: { cookie },
      });
      expect(logout.status).toBe(204);

      const afterLogout = await app.server.inject({
        method: 'GET',
        url: '/api/v1/auth/me',
        headers: { cookie },
      });
      expect(afterLogout.status).toBe(401);
    } finally {
      await app.db.close();
    }
  });

  it('rejects bad credentials', async () => {
    const app = await createTestApp({ authMode: 'session' });
    try {
      await app.db.seed();
      const response = await login(app, 'admin@example.com', 'wrong-password');
      expect(response.status).toBe(401);
      expect(response.headers['content-type']).toContain('application/problem+json');
    } finally {
      await app.db.close();
    }
  });
});

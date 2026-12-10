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

function csrfCookieHeader(setCookie: string | string[] | undefined): string {
  const values = Array.isArray(setCookie) ? setCookie : [setCookie ?? ''];
  for (const value of values) {
    if (value.startsWith('csrf=')) return value.split(';')[0] ?? value;
  }
  throw new Error('csrf cookie missing');
}

async function login(app: TestApp, email: string, password: string) {
  const challenge = await app.server.inject({ method: 'GET', url: '/api/v1/auth/csrf' });
  const token = challenge.json<{ csrfToken: string }>().csrfToken;
  const cookie = csrfCookieHeader(challenge.headers['set-cookie']);
  return app.server.inject({
    method: 'POST',
    url: '/api/v1/auth/login',
    headers: { cookie, 'x-csrf-token': token },
    payload: { email, password },
  });
}

describe('session auth integration', () => {
  it('logs in the seeded admin, reads /me and enforces permissions', async () => {
    const app = await createTestApp({ authMode: 'session' });
    try {
      const seeded = await app.db.seed();
      expect(seeded.applied).toContain('002-rbac-baseline');

      const loginResponse = await login(app, 'admin@example.com', 'admin-dev-password');
      expect(loginResponse.status).toBe(200);
      const body = loginResponse.json<{ principal: { roles: string[] }; csrfToken: string }>();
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
        headers: { cookie, 'x-csrf-token': body.csrfToken },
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
      const csrfToken = loginResponse.json<{ csrfToken: string }>().csrfToken;

      const list = await app.server.inject({
        method: 'GET',
        url: '/api/v1/users',
        headers: { cookie },
      });
      expect(list.status).toBe(200);

      const forbidden = await app.server.inject({
        method: 'POST',
        url: '/api/v1/users',
        headers: { cookie, 'x-csrf-token': csrfToken },
        payload: { email: 'blocked@example.com', name: 'Blocked' },
      });
      expect(forbidden.status).toBe(403);

      const logout = await app.server.inject({
        method: 'DELETE',
        url: '/api/v1/auth/session',
        headers: { cookie, 'x-csrf-token': csrfToken },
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

  it('lists sessions and revokes all but the current one', async () => {
    const app = await createTestApp({ authMode: 'session' });
    try {
      await app.db.seed();
      const first = await login(app, 'admin@example.com', 'admin-dev-password');
      const firstCookie = cookieHeader(first.headers['set-cookie']);
      const firstCsrf = first.json<{ csrfToken: string }>().csrfToken;

      const second = await login(app, 'admin@example.com', 'admin-dev-password');
      const secondCookie = cookieHeader(second.headers['set-cookie']);

      const sessions = await app.server.inject({
        method: 'GET',
        url: '/api/v1/auth/sessions',
        headers: { cookie: firstCookie },
      });
      expect(sessions.status).toBe(200);
      expect(
        sessions.json<{ data: { id: string; createdAt: string; expiresAt: string }[] }>().data
          .length,
      ).toBeGreaterThanOrEqual(2);

      const revoked = await app.server.inject({
        method: 'DELETE',
        url: '/api/v1/auth/sessions?keepCurrent=true',
        headers: { cookie: firstCookie, 'x-csrf-token': firstCsrf },
      });
      expect(revoked.status).toBe(200);
      expect(revoked.json<{ revoked: number }>().revoked).toBeGreaterThanOrEqual(1);

      const oldSession = await app.server.inject({
        method: 'GET',
        url: '/api/v1/auth/me',
        headers: { cookie: secondCookie },
      });
      expect(oldSession.status).toBe(401);

      const currentSession = await app.server.inject({
        method: 'GET',
        url: '/api/v1/auth/me',
        headers: { cookie: firstCookie },
      });
      expect(currentSession.status).toBe(200);
    } finally {
      await app.db.close();
    }
  });

  it('locks an account after five failed logins', async () => {
    const app = await createTestApp({ authMode: 'session' });
    try {
      await app.db.seed();
      for (let attempt = 0; attempt < 5; attempt += 1) {
        const failed = await login(app, 'admin@example.com', 'wrong-password-1!');
        expect(failed.status).toBe(401);
      }
      const locked = await login(app, 'admin@example.com', 'admin-dev-password');
      expect(locked.status).toBe(429);
      expect(locked.json<{ detail: string }>().detail).toContain('Too many failed sign-in attempts');
    } finally {
      await app.db.close();
    }
  });
});

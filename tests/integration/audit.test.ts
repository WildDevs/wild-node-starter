import { uuidv7 } from 'uuidv7';

import { describe, expect, it } from 'vitest';

import type { TestApp } from '../helpers/test-app.js';
import { createTestApp } from '../helpers/test-app.js';

/**
 * Audit trail integration: security-relevant actions must produce append-only
 * events with actor, outcome, request correlation and integrity hash, and the
 * read API must be restricted to admins.
 */

function cookieNamed(setCookie: string | string[] | undefined, name: string): string {
  const values = Array.isArray(setCookie) ? setCookie : [setCookie ?? ''];
  for (const value of values) {
    if (value.startsWith(`${name}=`)) return value.split(';')[0] ?? value;
  }
  throw new Error(`cookie ${name} missing`);
}

async function challenge(app: TestApp): Promise<{ token: string; cookie: string }> {
  const response = await app.server.inject({ method: 'GET', url: '/api/v1/auth/csrf' });
  return {
    token: response.json<{ csrfToken: string }>().csrfToken,
    cookie: cookieNamed(response.headers['set-cookie'], 'csrf'),
  };
}

async function login(app: TestApp, email: string, password: string) {
  const csrf = await challenge(app);
  return app.server.inject({
    method: 'POST',
    url: '/api/v1/auth/login',
    headers: { cookie: csrf.cookie, 'x-csrf-token': csrf.token },
    payload: { email, password },
  });
}

describe('audit trail', () => {
  it('records logins, failures, user creation, denials and audit reads', async () => {
    const app = await createTestApp({ authMode: 'session' });
    try {
      await app.db.seed();

      const failed = await login(app, 'admin@example.com', 'wrong-password');
      expect(failed.status).toBe(401);

      const adminLogin = await login(app, 'admin@example.com', 'admin-dev-password');
      expect(adminLogin.status).toBe(200);
      const adminCookie = cookieNamed(adminLogin.headers['set-cookie'], 'sid');
      const adminCsrf = adminLogin.json<{ csrfToken: string }>().csrfToken;

      const memberHash = await app.hasher.hash('member-password');
      await app.authRepository.createUserWithRole({
        id: uuidv7(),
        email: 'member@example.com',
        name: 'Member',
        passwordHash: memberHash,
        roleName: 'member',
      });
      const memberLogin = await login(app, 'member@example.com', 'member-password');
      const memberCookie = cookieNamed(memberLogin.headers['set-cookie'], 'sid');
      const memberCsrf = memberLogin.json<{ csrfToken: string }>().csrfToken;

      const denied = await app.server.inject({
        method: 'POST',
        url: '/api/v1/users',
        headers: { cookie: memberCookie, 'x-csrf-token': memberCsrf },
        payload: { email: 'denied@example.com', name: 'Denied' },
      });
      expect(denied.status).toBe(403);

      const created = await app.server.inject({
        method: 'POST',
        url: '/api/v1/users',
        headers: { cookie: adminCookie, 'x-csrf-token': adminCsrf },
        payload: { email: 'audited@example.com', name: 'Audited' },
      });
      expect(created.status).toBe(201);

      const auditApi = await app.server.inject({
        method: 'GET',
        url: '/api/v1/audit?limit=50',
        headers: { cookie: adminCookie },
      });
      expect(auditApi.status).toBe(200);
      const body = auditApi.json<{
        data: { action: string; outcome: string; integrityHash: string }[];
        meta: { total: number };
      }>();
      expect(body.meta.total).toBeGreaterThanOrEqual(4);
      expect(body.data.map((row) => row.action)).toEqual(
        expect.arrayContaining(['auth.login', 'user.created', 'authz.denied']),
      );
      expect(body.data.some((row) => row.action === 'auth.login' && row.outcome === 'failure')).toBe(
        true,
      );
      expect(body.data.every((row) => /^[a-f0-9]{64}$/.test(row.integrityHash))).toBe(true);

      const repository = app.auditRepository;
      expect(repository).toBeDefined();
      if (repository !== undefined) {
        const filtered = await repository.query({
          action: 'auth.login',
          outcome: 'success',
          limit: 10,
          offset: 0,
        });
        expect(filtered.total).toBeGreaterThanOrEqual(2);
        expect(filtered.rows.every((row) => row.action === 'auth.login')).toBe(true);

        const reads = await repository.query({ action: 'audit.read', limit: 10, offset: 0 });
        expect(reads.total).toBe(1);
      }
    } finally {
      await app.db.close();
    }
  });

  it('keeps the audit API admin-only', async () => {
    const app = await createTestApp({ authMode: 'session' });
    try {
      await app.db.seed();

      const anonymous = await app.server.inject({ method: 'GET', url: '/api/v1/audit' });
      expect(anonymous.status).toBe(401);
      expect(anonymous.headers['content-type']).toContain('application/problem+json');

      const memberHash = await app.hasher.hash('member-password');
      await app.authRepository.createUserWithRole({
        id: uuidv7(),
        email: 'member@example.com',
        name: 'Member',
        passwordHash: memberHash,
        roleName: 'member',
      });
      const memberLogin = await login(app, 'member@example.com', 'member-password');
      const memberCookie = cookieNamed(memberLogin.headers['set-cookie'], 'sid');

      const forbidden = await app.server.inject({
        method: 'GET',
        url: '/api/v1/audit',
        headers: { cookie: memberCookie },
      });
      expect(forbidden.status).toBe(403);
    } finally {
      await app.db.close();
    }
  });
});

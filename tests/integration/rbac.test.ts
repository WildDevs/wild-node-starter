import { uuidv7 } from 'uuidv7';

import { describe, expect, it } from 'vitest';

import type { TestApp } from '../helpers/test-app.js';
import { createTestApp } from '../helpers/test-app.js';

/**
 * RBAC management API: catalogs, user-role assignment/revocation, permission
 * enforcement and audit events.
 */

function cookieNamed(setCookie: string | string[] | undefined, name: string): string {
  const values = Array.isArray(setCookie) ? setCookie : [setCookie ?? ''];
  for (const value of values) {
    if (value.startsWith(`${name}=`)) return value.split(';')[0] ?? value;
  }
  throw new Error(`cookie ${name} missing`);
}

async function login(app: TestApp, email: string, password: string) {
  const challenge = await app.server.inject({ method: 'GET', url: '/api/v1/auth/csrf' });
  const token = challenge.json<{ csrfToken: string }>().csrfToken;
  const cookie = cookieNamed(challenge.headers['set-cookie'], 'csrf');
  return app.server.inject({
    method: 'POST',
    url: '/api/v1/auth/login',
    headers: { cookie, 'x-csrf-token': token },
    payload: { email, password },
  });
}

describe('rbac management', () => {
  it('lists roles and permissions and assigns/revokes roles with audit events', async () => {
    const app = await createTestApp({ authMode: 'session' });
    try {
      await app.db.seed();
      const loginResponse = await login(app, 'admin@example.com', 'admin-dev-password');
      expect(loginResponse.status).toBe(200);
      const adminCookie = cookieNamed(loginResponse.headers['set-cookie'], 'sid');
      const adminCsrf = loginResponse.json<{ csrfToken: string }>().csrfToken;

      const roles = await app.server.inject({
        method: 'GET',
        url: '/api/v1/rbac/roles',
        headers: { cookie: adminCookie },
      });
      expect(roles.status).toBe(200);
      const roleList = roles.json<{
        data: { id: string; name: string; permissions: string[] }[];
      }>().data;
      const adminRole = roleList.find((role) => role.name === 'admin');
      const memberRole = roleList.find((role) => role.name === 'member');
      expect(adminRole?.permissions).toContain('users:write');
      expect(memberRole).toBeDefined();

      const permissions = await app.server.inject({
        method: 'GET',
        url: '/api/v1/rbac/permissions',
        headers: { cookie: adminCookie },
      });
      expect(permissions.status).toBe(200);
      expect(
        permissions.json<{ data: { code: string }[] }>().data.map((entry) => entry.code),
      ).toEqual(expect.arrayContaining(['users:read', 'users:write', 'roles:manage']));

      const user = await app.users.create({
        id: uuidv7(),
        email: 'assignee@example.com',
        name: 'Assignee',
      });

      const assigned = await app.server.inject({
        method: 'PUT',
        url: `/api/v1/users/${user.id}/roles/${memberRole?.id ?? ''}`,
        headers: { cookie: adminCookie, 'x-csrf-token': adminCsrf },
      });
      expect(assigned.status).toBe(200);
      expect(assigned.json<{ data: { name: string }[] }>().data.map((role) => role.name)).toContain(
        'member',
      );

      const duplicate = await app.server.inject({
        method: 'PUT',
        url: `/api/v1/users/${user.id}/roles/${memberRole?.id ?? ''}`,
        headers: { cookie: adminCookie, 'x-csrf-token': adminCsrf },
      });
      expect(duplicate.status).toBe(200);

      const userRoles = await app.server.inject({
        method: 'GET',
        url: `/api/v1/users/${user.id}/roles`,
        headers: { cookie: adminCookie },
      });
      expect(userRoles.status).toBe(200);
      expect(
        userRoles.json<{ data: { name: string }[] }>().data.some((role) => role.name === 'member'),
      ).toBe(true);

      const revoked = await app.server.inject({
        method: 'DELETE',
        url: `/api/v1/users/${user.id}/roles/${memberRole?.id ?? ''}`,
        headers: { cookie: adminCookie, 'x-csrf-token': adminCsrf },
      });
      expect(revoked.status).toBe(204);

      const missing = await app.server.inject({
        method: 'DELETE',
        url: `/api/v1/users/${user.id}/roles/${memberRole?.id ?? ''}`,
        headers: { cookie: adminCookie, 'x-csrf-token': adminCsrf },
      });
      expect(missing.status).toBe(404);

      const unknownUser = await app.server.inject({
        method: 'PUT',
        url: `/api/v1/users/does-not-exist/roles/${memberRole?.id ?? ''}`,
        headers: { cookie: adminCookie, 'x-csrf-token': adminCsrf },
      });
      expect(unknownUser.status).toBe(404);

      const repository = app.auditRepository;
      if (repository !== undefined) {
        const events = await repository.query({ limit: 50, offset: 0 });
        expect(events.rows.some((row) => row.action === 'role.assigned')).toBe(true);
        expect(events.rows.some((row) => row.action === 'role.revoked')).toBe(true);
      }
    } finally {
      await app.db.close();
    }
  });

  it('denies RBAC management to members and anonymous callers', async () => {
    const app = await createTestApp({ authMode: 'session' });
    try {
      await app.db.seed();

      const anonymous = await app.server.inject({ method: 'GET', url: '/api/v1/rbac/roles' });
      expect(anonymous.status).toBe(401);

      const memberHash = await app.hasher.hash('member-password');
      await app.authRepository.createUserWithRole({
        id: uuidv7(),
        email: 'member@example.com',
        name: 'Member',
        passwordHash: memberHash,
        roleName: 'member',
      });
      const loginResponse = await login(app, 'member@example.com', 'member-password');
      expect(loginResponse.status).toBe(200);
      const cookie = cookieNamed(loginResponse.headers['set-cookie'], 'sid');
      const csrf = loginResponse.json<{ csrfToken: string }>().csrfToken;
      const roles = await app.server.inject({
        method: 'GET',
        url: '/api/v1/rbac/roles',
        headers: { cookie },
      });
      expect(roles.status).toBe(403);

      const put = await app.server.inject({
        method: 'PUT',
        url: '/api/v1/users/whatever/roles/whatever',
        headers: { cookie, 'x-csrf-token': csrf },
      });
      expect(put.status).toBe(403);
    } finally {
      await app.db.close();
    }
  });

  it('creates, updates and deletes custom roles while protecting admin', async () => {
    const app = await createTestApp({ authMode: 'session' });
    try {
      await app.db.seed();
      const loginResponse = await login(app, 'admin@example.com', 'admin-dev-password');
      const cookie = cookieNamed(loginResponse.headers['set-cookie'], 'sid');
      const csrf = loginResponse.json<{ csrfToken: string }>().csrfToken;
      const headers = { cookie, 'x-csrf-token': csrf };

      const roles = await app.server.inject({
        method: 'GET',
        url: '/api/v1/rbac/roles',
        headers: { cookie },
      });
      const adminRole = roles.json<{ data: { id: string; name: string }[] }>().data.find(
        (role) => role.name === 'admin',
      );

      const created = await app.server.inject({
        method: 'POST',
        url: '/api/v1/rbac/roles',
        headers,
        payload: { name: 'editor', description: 'Edits users', permissions: ['users:read'] },
      });
      expect(created.status).toBe(201);
      const editor = created.json<{ id: string; permissions: string[] }>();
      expect(editor.permissions).toEqual(['users:read']);

      const duplicate = await app.server.inject({
        method: 'POST',
        url: '/api/v1/rbac/roles',
        headers,
        payload: { name: 'editor', permissions: [] },
      });
      expect(duplicate.status).toBe(409);

      const updated = await app.server.inject({
        method: 'PATCH',
        url: `/api/v1/rbac/roles/${editor.id}`,
        headers,
        payload: { description: 'Reads and writes users', permissions: ['users:read', 'users:write'] },
      });
      expect(updated.status).toBe(200);
      expect(updated.json<{ permissions: string[] }>().permissions).toEqual([
        'users:read',
        'users:write',
      ]);

      const adminUpdate = await app.server.inject({
        method: 'PATCH',
        url: `/api/v1/rbac/roles/${adminRole?.id ?? ''}`,
        headers,
        payload: { description: 'hacked' },
      });
      expect(adminUpdate.status).toBe(403);

      const unknownPermission = await app.server.inject({
        method: 'PATCH',
        url: `/api/v1/rbac/roles/${editor.id}`,
        headers,
        payload: { description: 'bad', permissions: ['nope:read'] },
      });
      expect(unknownPermission.status).toBe(400);

      const deleted = await app.server.inject({
        method: 'DELETE',
        url: `/api/v1/rbac/roles/${editor.id}`,
        headers,
      });
      expect(deleted.status).toBe(204);

      const adminDelete = await app.server.inject({
        method: 'DELETE',
        url: `/api/v1/rbac/roles/${adminRole?.id ?? ''}`,
        headers,
      });
      expect(adminDelete.status).toBe(403);

      const missing = await app.server.inject({
        method: 'DELETE',
        url: `/api/v1/rbac/roles/${editor.id}`,
        headers,
      });
      expect(missing.status).toBe(404);

      const repository = app.auditRepository;
      if (repository !== undefined) {
        const events = await repository.query({ limit: 50, offset: 0 });
        expect(events.rows.some((row) => row.action === 'role.created')).toBe(true);
        expect(events.rows.some((row) => row.action === 'role.updated')).toBe(true);
        expect(events.rows.some((row) => row.action === 'role.deleted')).toBe(true);
      }
    } finally {
      await app.db.close();
    }
  });
});

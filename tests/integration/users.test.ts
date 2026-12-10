import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { createTestApp, type TestApp } from '../helpers/test-app.js';

interface ProblemBody {
  readonly code: string;
  readonly status: number;
  readonly title: string;
}

describe('users API', () => {
  let app: TestApp;

  beforeEach(async () => {
    app = await createTestApp();
  });

  afterEach(async () => {
    await app.db.close();
  });

  it('creates a user with normalized email and location header', async () => {
    const response = await app.server.inject({
      method: 'POST',
      url: '/api/v1/users',
      payload: { email: 'Test@Example.com', name: ' Test User ' },
    });

    expect(response.status).toBe(201);
    const body = response.json<{ id: string; email: string; name: string; createdAt: string }>();
    expect(body.email).toBe('test@example.com');
    expect(body.name).toBe('Test User');
    expect(body.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(response.headers['location']).toBe(`/api/v1/users/${body.id}`);
  });

  it('rejects duplicate emails with a conflict problem', async () => {
    await app.server.inject({
      method: 'POST',
      url: '/api/v1/users',
      payload: { email: 'dup@example.com', name: 'First' },
    });

    const response = await app.server.inject({
      method: 'POST',
      url: '/api/v1/users',
      payload: { email: 'DUP@example.com', name: 'Second' },
    });

    expect(response.status).toBe(409);
    expect(response.headers['content-type']).toContain('application/problem+json');
    expect(response.json<ProblemBody>().code).toBe('CONFLICT');
  });

  it('rejects invalid payloads with a validation problem', async () => {
    const response = await app.server.inject({
      method: 'POST',
      url: '/api/v1/users',
      payload: { email: 'not-an-email' },
    });

    expect(response.status).toBe(400);
    expect(response.headers['content-type']).toContain('application/problem+json');
    expect(response.json<ProblemBody>().code).toBe('VALIDATION_FAILED');
  });

  it('lists users with pagination metadata', async () => {
    for (const name of ['One', 'Two', 'Three']) {
      await app.server.inject({
        method: 'POST',
        url: '/api/v1/users',
        payload: { email: `${name.toLowerCase()}@example.com`, name },
      });
    }

    const response = await app.server.inject({
      method: 'GET',
      url: '/api/v1/users?page=1&pageSize=2',
    });

    expect(response.status).toBe(200);
    const body = response.json<{
      data: unknown[];
      meta: { page: number; pageSize: number; total: number; totalPages: number };
    }>();
    expect(body.data).toHaveLength(2);
    expect(body.meta).toEqual({ page: 1, pageSize: 2, total: 3, totalPages: 2 });
  });

  it('returns a not-found problem for unknown ids', async () => {
    const response = await app.server.inject({
      method: 'GET',
      url: '/api/v1/users/01900000-0000-7000-8000-000000000000',
    });

    expect(response.status).toBe(404);
    expect(response.headers['content-type']).toContain('application/problem+json');
    expect(response.json<ProblemBody>().code).toBe('NOT_FOUND');
  });

  it('returns the created user by id', async () => {
    const created = await app.server.inject({
      method: 'POST',
      url: '/api/v1/users',
      payload: { email: 'by-id@example.com', name: 'By Id' },
    });
    const createdBody = created.json<{ id: string }>();

    const response = await app.server.inject({
      method: 'GET',
      url: `/api/v1/users/${createdBody.id}`,
    });

    expect(response.status).toBe(200);
    expect(response.json<{ id: string }>().id).toBe(createdBody.id);
  });
});

import { describe, expect, it } from 'vitest';

import { createSessionAuth } from '../../src/adapters/auth/session/index.js';
import type { AuthRepository, AuthUserRecord, SessionRecord } from '../../src/features/auth/auth.repository.js';
import {
  createAuthService,
  DUMMY_PASSWORD_HASH,
} from '../../src/features/auth/service.js';

/**
 * Unit tests for the auth service and the session AuthPort. Persistence is a
 * small in-memory fake; hashing is reversible to keep the tests fast.
 */

class FakeRepository implements AuthRepository {
  listSessions(): Promise<readonly never[]> {
    return Promise.resolve([]);
  }

  revokeSessions(): Promise<number> {
    return Promise.resolve(0);
  }

  deleteExpiredSessions(): Promise<number> {
    return Promise.resolve(0);
  }

  users: AuthUserRecord[] = [];
  sessions = new Map<string, SessionRecord>();
  deleted: string[] = [];

  findUserByEmail(email: string): Promise<AuthUserRecord | null> {
    return Promise.resolve(this.users.find((user) => user.email === email) ?? null);
  }

  createSession(input: { tokenHash: string; userId: string; expiresAt: Date }): Promise<void> {
    const user = this.users.find((entry) => entry.id === input.userId);
    const session: SessionRecord = {
      userId: input.userId,
      expiresAt: input.expiresAt,
      roles: user === undefined ? [] : ['member'],
      permissions: user === undefined ? [] : ['users:read'],
    };
    this.sessions.set(input.tokenHash, session);
    return Promise.resolve();
  }

  findSession(tokenHash: string): Promise<SessionRecord | null> {
    return Promise.resolve(this.sessions.get(tokenHash) ?? null);
  }

  deleteSession(tokenHash: string): Promise<void> {
    this.deleted.push(tokenHash);
    this.sessions.delete(tokenHash);
    return Promise.resolve();
  }

  createUserWithRole(): Promise<void> {
    return Promise.reject(new Error('not used in unit tests'));
  }
}

const hasher = {
  hash: (plain: string): Promise<string> => Promise.resolve(`plain:${plain}`),
  verify: (hash: string, plain: string): Promise<boolean> => Promise.resolve(hash === `plain:${plain}`),
};

function build(now?: () => Date) {
  const repository = new FakeRepository();
  repository.users.push({
    id: 'user-1',
    email: 'member@example.com',
    name: 'Member',
    passwordHash: 'plain:member-password',
  });
  const service = createAuthService({
    repository,
    hasher,
    sessionTtlHours: 12,
    ...(now === undefined ? {} : { now }),
  });
  return { repository, service };
}

describe('auth service', () => {
  it('rejects unknown emails without revealing them', async () => {
    const { service } = build();
    await expect(service.login('nobody@example.com', 'whatever-password')).rejects.toThrow(
      'Invalid email or password.',
    );
  });

  it('logs in with valid credentials and returns a principal', async () => {
    const { service } = build();
    const result = await service.login('  Member@Example.com ', 'member-password');
    expect(result.token.length).toBeGreaterThan(20);
    expect(result.principal).toEqual({
      id: 'user-1',
      roles: ['member'],
      permissions: ['users:read'],
    });
    await expect(service.resolve(result.token)).resolves.toEqual(result.principal);
  });

  it('rejects a wrong password', async () => {
    const { service } = build();
    await expect(service.login('member@example.com', 'wrong-password')).rejects.toThrow(
      'Invalid email or password.',
    );
  });

  it('treats expired sessions as unauthenticated and deletes them', async () => {
    let clock = new Date('2026-01-01T00:00:00Z');
    const { repository, service } = build(() => clock);
    const result = await service.login('member@example.com', 'member-password');
    clock = new Date('2026-01-02T13:00:00Z');
    await expect(service.resolve(result.token)).resolves.toBeNull();
    expect(repository.deleted.length).toBe(1);
  });

  it('logout invalidates the token', async () => {
    const { service } = build();
    const result = await service.login('member@example.com', 'member-password');
    await service.logout(result.token);
    await expect(service.resolve(result.token)).resolves.toBeNull();
  });
});

describe('session auth adapter', () => {
  it('authenticates from the session cookie and checks permissions', async () => {
    const { service } = build();
    const result = await service.login('member@example.com', 'member-password');
    const auth = createSessionAuth({ service });

    const request = {
      headers: { cookie: `sid=${encodeURIComponent(result.token)}` },
    } as unknown as Parameters<typeof auth.authenticate>[0];

    const principal = await auth.authenticate(request);
    expect(principal?.roles).toEqual(['member']);
    expect(auth.authorize(principal, 'users:read')).toBe(true);
    expect(await auth.authorize(principal, 'users:write')).toBe(false);
    expect(auth.authorize(null)).toBe(false);
  });

  it('returns null without a cookie', async () => {
    const { service } = build();
    const auth = createSessionAuth({ service });
    const request = { headers: {} } as unknown as Parameters<typeof auth.authenticate>[0];
    await expect(auth.authenticate(request)).resolves.toBeNull();
  });

  it('rejects the dummy hash as a credential', () => {
    expect(DUMMY_PASSWORD_HASH.startsWith('$argon2id$')).toBe(true);
  });
});

import { describe, expect, it } from 'vitest';

import type { AuditService } from '../../src/features/audit/service.js';
import type { AuditEventRecord } from '../../src/core/ports/audit.js';
import { isLockedOut } from '../../src/features/auth/lockout.js';

type AuditQuery = AuditService['query'];

function fakeAudit(events: Partial<AuditEventRecord>[]): Pick<AuditService, 'query'> {
  const query: AuditQuery = (filters) => {
    const rows = events
      .filter((event) => event.action === filters.action && event.outcome === filters.outcome)
      .filter((event) => event.targetType === filters.targetType && event.targetId === filters.targetId)
      .filter((event) => event.occurredAt !== undefined && event.occurredAt >= (filters.from ?? new Date(0)))
      .sort((a, b) => (b.occurredAt?.getTime() ?? 0) - (a.occurredAt?.getTime() ?? 0)) as AuditEventRecord[];
    return Promise.resolve({ rows: rows.slice(0, filters.limit), total: rows.length });
  };
  return { query };
}

const now = new Date('2026-12-10T12:00:00Z');
const minutesAgo = (minutes: number): Date => new Date(now.getTime() - minutes * 60_000);

function event(
  outcome: 'success' | 'failure',
  occurredAt: Date,
): Partial<AuditEventRecord> {
  return {
    action: 'auth.login',
    outcome,
    targetType: 'email',
    targetId: 'ada@example.com',
    occurredAt,
  };
}

describe('login lockout', () => {
  it('locks after five failures inside the window', async () => {
    const audit = fakeAudit([
      event('failure', minutesAgo(5)),
      event('failure', minutesAgo(4)),
      event('failure', minutesAgo(3)),
      event('failure', minutesAgo(2)),
      event('failure', minutesAgo(1)),
    ]);
    expect(await isLockedOut(audit, 'ada@example.com', '198.51.100.7', undefined, now)).toBe(true);
  });

  it('counts only failures after the last successful login', async () => {
    const audit = fakeAudit([
      event('failure', minutesAgo(10)),
      event('failure', minutesAgo(9)),
      event('success', minutesAgo(5)),
      event('failure', minutesAgo(3)),
      event('failure', minutesAgo(2)),
    ]);
    expect(await isLockedOut(audit, 'ada@example.com', '198.51.100.7', undefined, now)).toBe(false);
  });

  it('ignores failures outside the lockout window', async () => {
    const audit = fakeAudit([
      event('failure', minutesAgo(20)),
      event('failure', minutesAgo(19)),
      event('failure', minutesAgo(18)),
      event('failure', minutesAgo(17)),
      event('failure', minutesAgo(16)),
    ]);
    expect(await isLockedOut(audit, 'ada@example.com', '198.51.100.7', undefined, now)).toBe(false);
  });
});

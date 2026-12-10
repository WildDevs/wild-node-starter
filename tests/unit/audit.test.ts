import { describe, expect, it } from 'vitest';

import type {
  AuditEventRecord,
  AuditListFilters,
  AuditPage,
  AuditRepository,
} from '../../src/core/ports/audit.js';
import { canonicalJson, createAuditService } from '../../src/features/audit/service.js';
import { createLogger } from '../../src/core/logger.js';

/**
 * Audit service unit tests: canonical hashing and persistence contract.
 */

class MemoryAuditRepository implements AuditRepository {
  readonly rows: AuditEventRecord[] = [];

  append(record: AuditEventRecord): Promise<void> {
    this.rows.push(record);
    return Promise.resolve();
  }

  query(filters: AuditListFilters): Promise<AuditPage> {
    const rows = this.rows.slice(filters.offset, filters.offset + filters.limit);
    return Promise.resolve({ rows, total: this.rows.length });
  }
}

const logger = createLogger({ level: 'silent', environment: 'test' });

describe('audit service', () => {
  it('canonicalizes nested metadata deterministically', () => {
    expect(canonicalJson({ b: 1, a: { d: 2, c: [3, { z: 4, y: 5 }] } })).toBe(
      '{"a":{"c":[3,{"y":5,"z":4}],"d":2},"b":1}',
    );
  });

  it('appends records with a keyed integrity hash', async () => {
    const repository = new MemoryAuditRepository();
    const service = createAuditService({ repository, secret: 'test-secret', logger });

    const recorded = await service.record({
      actorId: 'user-1',
      actorType: 'user',
      action: 'user.created',
      targetType: 'user',
      targetId: 'user-2',
      outcome: 'success',
      metadata: { source: 'test', nested: { b: 1, a: 2 } },
    });

    expect(recorded).toBe(true);
    expect(repository.rows).toHaveLength(1);
    const [row] = repository.rows;
    expect(row?.integrityHash).toMatch(/^[a-f0-9]{64}$/);
    expect(row?.occurredAt).toBeInstanceOf(Date);

    const page = await service.query({ limit: 10, offset: 0 });
    expect(page.total).toBe(1);
  });

  it('does not throw when the repository fails, but reports false', async () => {
    const failing: AuditRepository = {
      append: () => Promise.reject(new Error('database down')),
      query: () => Promise.resolve({ rows: [], total: 0 }),
    };
    const service = createAuditService({ repository: failing, secret: 'test-secret', logger });
    await expect(
      service.record({ actorType: 'system', action: 'test', outcome: 'failure' }),
    ).resolves.toBe(false);
  });
});

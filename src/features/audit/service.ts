import { createHmac } from 'node:crypto';

import { uuidv7 } from 'uuidv7';

import type { Logger } from '../../core/logger.js';
import type {
  AuditEventInput,
  AuditEventRecord,
  AuditListFilters,
  AuditPage,
  AuditRepository,
} from '../../core/ports/audit.js';

/**
 * Audit service: assigns identity and time, computes a keyed integrity hash
 * over the canonical event payload and delegates persistence. Reads are
 * paginated. Audit write failures are logged and do not break the business
 * operation; ship the log stream to a SIEM and alert on write errors.
 */

export interface AuditService {
  record(input: AuditEventInput): Promise<boolean>;
  query(filters: AuditListFilters): Promise<AuditPage>;
}

export interface AuditServiceOptions {
  readonly repository: AuditRepository;
  readonly secret: string;
  readonly logger: Logger;
}

export function createAuditService(options: AuditServiceOptions): AuditService {
  return {
    async record(input: AuditEventInput): Promise<boolean> {
      const occurredAt = new Date();
      const record: AuditEventRecord = {
        ...input,
        id: uuidv7(),
        occurredAt,
        integrityHash: integrityHash(options.secret, input, occurredAt),
      };
      try {
        await options.repository.append(record);
        return true;
      } catch (error) {
        options.logger.error({ err: error, action: input.action }, 'failed to append audit event');
        return false;
      }
    },

    async query(filters: AuditListFilters): Promise<AuditPage> {
      return options.repository.query(filters);
    },
  };
}

function integrityHash(
  secret: string,
  input: AuditEventInput,
  occurredAt: Date,
): string {
  const payload = canonicalJson([
    occurredAt.toISOString(),
    input.actorId ?? null,
    input.actorType,
    input.action,
    input.targetType ?? null,
    input.targetId ?? null,
    input.outcome,
    input.reason ?? null,
    input.requestId ?? null,
    input.ip ?? null,
    input.userAgent ?? null,
    input.metadata ?? null,
  ]);
  return createHmac('sha256', secret).update(payload).digest('hex');
}

/** Stable JSON: object keys are sorted recursively so hashes are reproducible. */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null';
  if (Array.isArray(value)) return `[${value.map((entry) => canonicalJson(entry)).join(',')}]`;
  const record = value as Record<string, unknown>;
  const entries = Object.keys(record)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${canonicalJson(record[key])}`);
  return `{${entries.join(',')}}`;
}

import type { Kysely } from 'kysely';

import type {
  AuditEventRecord,
  AuditListFilters,
  AuditPage,
  AuditRepository,
} from '../../../../core/ports/audit.js';
import type { StarterDatabase } from '../migrations.js';

/**
 * Kysely audit repository. Append-only, ISO timestamps, JSON metadata.
 */

export class KyselyAuditRepository implements AuditRepository {
  constructor(private readonly db: Kysely<StarterDatabase>) {}

  async append(record: AuditEventRecord): Promise<void> {
    await this.db
      .insertInto('audit_events')
      .values({
        id: record.id,
        occurred_at: record.occurredAt.toISOString(),
        actor_id: record.actorId ?? null,
        actor_type: record.actorType,
        action: record.action,
        target_type: record.targetType ?? null,
        target_id: record.targetId ?? null,
        outcome: record.outcome,
        reason: record.reason ?? null,
        request_id: record.requestId ?? null,
        ip: record.ip ?? null,
        user_agent: record.userAgent ?? null,
        metadata:
          record.metadata === undefined || record.metadata === null
            ? null
            : JSON.stringify(record.metadata),
        integrity_hash: record.integrityHash,
      })
      .execute();
  }

  async query(filters: AuditListFilters): Promise<AuditPage> {
    let rowsQuery = this.db.selectFrom('audit_events').selectAll();
    let countQuery = this.db
      .selectFrom('audit_events')
      .select((expression) => expression.fn.countAll<string>().as('count'));

    if (filters.actorId !== undefined) {
      rowsQuery = rowsQuery.where('actor_id', '=', filters.actorId);
      countQuery = countQuery.where('actor_id', '=', filters.actorId);
    }
    if (filters.action !== undefined) {
      rowsQuery = rowsQuery.where('action', '=', filters.action);
      countQuery = countQuery.where('action', '=', filters.action);
    }
    if (filters.targetType !== undefined) {
      rowsQuery = rowsQuery.where('target_type', '=', filters.targetType);
      countQuery = countQuery.where('target_type', '=', filters.targetType);
    }
    if (filters.targetId !== undefined) {
      rowsQuery = rowsQuery.where('target_id', '=', filters.targetId);
      countQuery = countQuery.where('target_id', '=', filters.targetId);
    }
    if (filters.outcome !== undefined) {
      rowsQuery = rowsQuery.where('outcome', '=', filters.outcome);
      countQuery = countQuery.where('outcome', '=', filters.outcome);
    }
    if (filters.ip !== undefined) {
      rowsQuery = rowsQuery.where('ip', '=', filters.ip);
      countQuery = countQuery.where('ip', '=', filters.ip);
    }
    if (filters.from !== undefined) {
      const from = filters.from.toISOString();
      rowsQuery = rowsQuery.where('occurred_at', '>=', from);
      countQuery = countQuery.where('occurred_at', '>=', from);
    }
    if (filters.to !== undefined) {
      const to = filters.to.toISOString();
      rowsQuery = rowsQuery.where('occurred_at', '<=', to);
      countQuery = countQuery.where('occurred_at', '<=', to);
    }

    const rows = await rowsQuery
      .orderBy('occurred_at', 'desc')
      .orderBy('id', 'desc')
      .limit(filters.limit)
      .offset(filters.offset)
      .execute();
    const countRow = await countQuery.executeTakeFirst();
    return { rows: rows.map(toRecord), total: Number(countRow?.count ?? 0) };
  }
}

interface AuditRow {
  readonly id: string;
  readonly occurred_at: string;
  readonly actor_id: string | null;
  readonly actor_type: string;
  readonly action: string;
  readonly target_type: string | null;
  readonly target_id: string | null;
  readonly outcome: string;
  readonly reason: string | null;
  readonly request_id: string | null;
  readonly ip: string | null;
  readonly user_agent: string | null;
  readonly metadata: string | null;
  readonly integrity_hash: string;
}

function toRecord(row: AuditRow): AuditEventRecord {
  return {
    id: row.id,
    occurredAt: new Date(row.occurred_at),
    actorId: row.actor_id,
    actorType: row.actor_type as AuditEventRecord['actorType'],
    action: row.action,
    targetType: row.target_type,
    targetId: row.target_id,
    outcome: row.outcome as AuditEventRecord['outcome'],
    reason: row.reason,
    requestId: row.request_id,
    ip: row.ip,
    userAgent: row.user_agent,
    metadata: row.metadata === null ? null : (JSON.parse(row.metadata) as Record<string, unknown>),
    integrityHash: row.integrity_hash,
  };
}

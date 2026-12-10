import { sql, type SQL } from 'drizzle-orm';

import type {
  AuditEventRecord,
  AuditListFilters,
  AuditPage,
  AuditRepository,
} from '../../../../core/ports/audit.js';
import type { QueryExecutor } from '../executor.js';

/**
 * Drizzle audit repository using SQL templates through the shared executor.
 */

export class DrizzleAuditRepository implements AuditRepository {
  constructor(private readonly executor: QueryExecutor) {}

  async append(record: AuditEventRecord): Promise<void> {
    await this.executor.run(sql`
      insert into audit_events (
        id, occurred_at, actor_id, actor_type, action, target_type, target_id,
        outcome, reason, request_id, ip, user_agent, metadata, integrity_hash
      ) values (
        ${record.id}, ${record.occurredAt.toISOString()}, ${record.actorId ?? null},
        ${record.actorType}, ${record.action}, ${record.targetType ?? null},
        ${record.targetId ?? null}, ${record.outcome}, ${record.reason ?? null},
        ${record.requestId ?? null}, ${record.ip ?? null}, ${record.userAgent ?? null},
        ${record.metadata === undefined || record.metadata === null ? null : JSON.stringify(record.metadata)},
        ${record.integrityHash}
      )
    `);
  }

  async query(filters: AuditListFilters): Promise<AuditPage> {
    const conditions: SQL[] = [];
    if (filters.actorId !== undefined) conditions.push(sql`actor_id = ${filters.actorId}`);
    if (filters.action !== undefined) conditions.push(sql`action = ${filters.action}`);
    if (filters.targetType !== undefined) conditions.push(sql`target_type = ${filters.targetType}`);
    if (filters.targetId !== undefined) conditions.push(sql`target_id = ${filters.targetId}`);
    if (filters.ip !== undefined) conditions.push(sql`ip = ${filters.ip}`);
    if (filters.outcome !== undefined) conditions.push(sql`outcome = ${filters.outcome}`);
    if (filters.from !== undefined) {
      conditions.push(sql`occurred_at >= ${filters.from.toISOString()}`);
    }
    if (filters.to !== undefined) conditions.push(sql`occurred_at <= ${filters.to.toISOString()}`);
    const where =
      conditions.length === 0 ? sql`` : sql` where ${sql.join(conditions, sql` and `)}`;

    const rows = await this.executor.rows<AuditRow>(sql`
      select * from audit_events${where}
      order by occurred_at desc, id desc
      limit ${filters.limit} offset ${filters.offset}
    `);
    const countRows = await this.executor.rows<{ count: string | number }>(sql`
      select count(*) as count from audit_events${where}
    `);
    return { rows: rows.map(toRecord), total: Number(countRows[0]?.count ?? 0) };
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

import { Between, LessThanOrEqual, MoreThanOrEqual, type DataSource, type FindOptionsWhere } from 'typeorm';

import type {
  AuditEventRecord,
  AuditListFilters,
  AuditPage,
  AuditRepository,
} from '../../../../core/ports/audit.js';
import { AuditEvent } from '../entities/audit.js';

/**
 * TypeORM audit repository. Append-only; ISO timestamps as strings.
 */

export class TypeOrmAuditRepository implements AuditRepository {
  constructor(private readonly dataSource: DataSource) {}

  async append(record: AuditEventRecord): Promise<void> {
    await this.dataSource.getRepository(AuditEvent).save({
      id: record.id,
      occurredAt: record.occurredAt.toISOString(),
      actorId: record.actorId ?? null,
      actorType: record.actorType,
      action: record.action,
      targetType: record.targetType ?? null,
      targetId: record.targetId ?? null,
      outcome: record.outcome,
      reason: record.reason ?? null,
      requestId: record.requestId ?? null,
      ip: record.ip ?? null,
      userAgent: record.userAgent ?? null,
      metadata:
        record.metadata === undefined || record.metadata === null
          ? null
          : JSON.stringify(record.metadata),
      integrityHash: record.integrityHash,
    });
  }

  async query(filters: AuditListFilters): Promise<AuditPage> {
    const where: FindOptionsWhere<AuditEvent> = {};
    if (filters.actorId !== undefined) where.actorId = filters.actorId;
    if (filters.action !== undefined) where.action = filters.action;
    if (filters.targetType !== undefined) where.targetType = filters.targetType;
    if (filters.targetId !== undefined) where.targetId = filters.targetId;
    if (filters.ip !== undefined) where.ip = filters.ip;
    if (filters.outcome !== undefined) where.outcome = filters.outcome;
    if (filters.from !== undefined && filters.to !== undefined) {
      where.occurredAt = Between(filters.from.toISOString(), filters.to.toISOString());
    } else if (filters.from !== undefined) {
      where.occurredAt = MoreThanOrEqual(filters.from.toISOString());
    } else if (filters.to !== undefined) {
      where.occurredAt = LessThanOrEqual(filters.to.toISOString());
    }

    const [rows, total] = await this.dataSource.getRepository(AuditEvent).findAndCount({
      where,
      order: { occurredAt: 'DESC', id: 'DESC' },
      skip: filters.offset,
      take: filters.limit,
    });
    return { rows: rows.map(toRecord), total };
  }
}

function toRecord(row: AuditEvent): AuditEventRecord {
  return {
    id: row.id,
    occurredAt: new Date(row.occurredAt),
    actorId: row.actorId,
    actorType: row.actorType as AuditEventRecord['actorType'],
    action: row.action,
    targetType: row.targetType,
    targetId: row.targetId,
    outcome: row.outcome as AuditEventRecord['outcome'],
    reason: row.reason,
    requestId: row.requestId,
    ip: row.ip,
    userAgent: row.userAgent,
    metadata: row.metadata === null ? null : (JSON.parse(row.metadata) as Record<string, unknown>),
    integrityHash: row.integrityHash,
  };
}

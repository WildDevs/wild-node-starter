import { Op } from 'sequelize';

import type {
  AuditEventRecord,
  AuditListFilters,
  AuditPage,
  AuditRepository,
} from '../../../../core/ports/audit.js';
import type { AuditEventInstance, AuditEventModel } from '../models/audit.js';

/**
 * Sequelize audit repository. Append-only: it exposes insert and paginated
 * read, no update or delete.
 */

export class SequelizeAuditRepository implements AuditRepository {
  constructor(private readonly model: AuditEventModel) {}

  async append(record: AuditEventRecord): Promise<void> {
    await this.model.create({
      id: record.id,
      occurredAt: record.occurredAt,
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
      metadata: record.metadata === undefined || record.metadata === null
        ? null
        : JSON.stringify(record.metadata),
      integrityHash: record.integrityHash,
    });
  }

  async query(filters: AuditListFilters): Promise<AuditPage> {
    const where: Record<string, unknown> = {};
    if (filters.actorId !== undefined) where.actorId = filters.actorId;
    if (filters.action !== undefined) where.action = filters.action;
    if (filters.targetType !== undefined) where.targetType = filters.targetType;
    if (filters.targetId !== undefined) where.targetId = filters.targetId;
    if (filters.ip !== undefined) where.ip = filters.ip;
    if (filters.outcome !== undefined) where.outcome = filters.outcome;
    if (filters.from !== undefined || filters.to !== undefined) {
      where.occurredAt = {
        ...(filters.from === undefined ? {} : { [Op.gte]: filters.from }),
        ...(filters.to === undefined ? {} : { [Op.lte]: filters.to }),
      };
    }

    const { rows, count } = await this.model.findAndCountAll({
      where,
      order: [
        ['occurredAt', 'DESC'],
        ['id', 'DESC'],
      ],
      limit: filters.limit,
      offset: filters.offset,
    });

    return { rows: rows.map(toRecord), total: count };
  }
}

function toRecord(row: AuditEventInstance): AuditEventRecord {
  return {
    id: row.id,
    occurredAt: row.occurredAt,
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

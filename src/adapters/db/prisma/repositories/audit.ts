import type { Prisma, PrismaClient } from '@prisma/client';

import type {
  AuditEventRecord,
  AuditListFilters,
  AuditPage,
  AuditRepository,
} from '../../../../core/ports/audit.js';

/**
 * Prisma audit repository. Append-only; ISO metadata stored as JSON string.
 */

export class PrismaAuditRepository implements AuditRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async append(record: AuditEventRecord): Promise<void> {
    await this.prisma.auditEvent.create({
      data: {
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
        metadata:
          record.metadata === undefined || record.metadata === null
            ? null
            : JSON.stringify(record.metadata),
        integrityHash: record.integrityHash,
      },
    });
  }

  async query(filters: AuditListFilters): Promise<AuditPage> {
    const where: Prisma.AuditEventWhereInput = {};
    if (filters.actorId !== undefined) where.actorId = filters.actorId;
    if (filters.action !== undefined) where.action = filters.action;
    if (filters.targetType !== undefined) where.targetType = filters.targetType;
    if (filters.targetId !== undefined) where.targetId = filters.targetId;
    if (filters.ip !== undefined) where.ip = filters.ip;
    if (filters.outcome !== undefined) where.outcome = filters.outcome;
    if (filters.from !== undefined || filters.to !== undefined) {
      where.occurredAt = {
        ...(filters.from === undefined ? {} : { gte: filters.from }),
        ...(filters.to === undefined ? {} : { lte: filters.to }),
      };
    }

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.auditEvent.findMany({
        where,
        orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }],
        skip: filters.offset,
        take: filters.limit,
      }),
      this.prisma.auditEvent.count({ where }),
    ]);
    return { rows: rows.map(toRecord), total };
  }
}

function toRecord(row: Prisma.AuditEventGetPayload<object>): AuditEventRecord {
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

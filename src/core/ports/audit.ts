/**
 * Audit port. Audit events are append-only records of security- and
 * data-relevant actions. The application writes them through AuditService;
 * adapters persist and paginate them.
 */

export type AuditOutcome = 'success' | 'failure' | 'denied';
export type AuditActorType = 'user' | 'system' | 'anonymous';

export interface AuditEventInput {
  readonly actorId?: string | null;
  readonly actorType: AuditActorType;
  readonly action: string;
  readonly targetType?: string | null;
  readonly targetId?: string | null;
  readonly outcome: AuditOutcome;
  readonly reason?: string | null;
  readonly requestId?: string | null;
  readonly ip?: string | null;
  readonly userAgent?: string | null;
  readonly metadata?: Record<string, unknown> | null;
}

export interface AuditEventRecord extends AuditEventInput {
  readonly id: string;
  readonly occurredAt: Date;
  readonly integrityHash: string;
}

export interface AuditListFilters {
  readonly actorId?: string | undefined;
  readonly action?: string | undefined;
  readonly targetType?: string | undefined;
  readonly targetId?: string | undefined;
  readonly outcome?: AuditOutcome | undefined;
  readonly ip?: string | undefined;
  readonly from?: Date | undefined;
  readonly to?: Date | undefined;
  readonly limit: number;
  readonly offset: number;
}

export interface AuditPage {
  readonly rows: readonly AuditEventRecord[];
  readonly total: number;
}

export interface AuditRepository {
  append(record: AuditEventRecord): Promise<void>;
  query(filters: AuditListFilters): Promise<AuditPage>;
}

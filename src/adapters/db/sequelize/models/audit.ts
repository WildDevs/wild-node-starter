import { DataTypes, type Model, type ModelStatic, type Sequelize } from 'sequelize';

export interface AuditEventAttributes {
  readonly id: string;
  readonly occurredAt: Date;
  readonly actorId: string | null;
  readonly actorType: string;
  readonly action: string;
  readonly targetType: string | null;
  readonly targetId: string | null;
  readonly outcome: string;
  readonly reason: string | null;
  readonly requestId: string | null;
  readonly ip: string | null;
  readonly userAgent: string | null;
  readonly metadata: string | null;
  readonly integrityHash: string;
}

export type AuditEventInstance = Model<AuditEventAttributes, AuditEventAttributes> &
  AuditEventAttributes;
export type AuditEventModel = ModelStatic<AuditEventInstance>;

export function defineAuditModel(sequelize: Sequelize): AuditEventModel {
  return sequelize.define<AuditEventInstance>(
    'AuditEvent',
    {
      id: { type: DataTypes.UUID, primaryKey: true, allowNull: false },
      occurredAt: { type: DataTypes.DATE, allowNull: false, field: 'occurred_at' },
      actorId: { type: DataTypes.UUID, allowNull: true, field: 'actor_id' },
      actorType: { type: DataTypes.STRING(16), allowNull: false, field: 'actor_type' },
      action: { type: DataTypes.STRING(64), allowNull: false },
      targetType: { type: DataTypes.STRING(64), allowNull: true, field: 'target_type' },
      targetId: { type: DataTypes.STRING(36), allowNull: true, field: 'target_id' },
      outcome: { type: DataTypes.STRING(16), allowNull: false },
      reason: { type: DataTypes.STRING(255), allowNull: true },
      requestId: { type: DataTypes.STRING(64), allowNull: true, field: 'request_id' },
      ip: { type: DataTypes.STRING(64), allowNull: true },
      userAgent: { type: DataTypes.STRING(255), allowNull: true, field: 'user_agent' },
      metadata: { type: DataTypes.TEXT, allowNull: true },
      integrityHash: { type: DataTypes.STRING(64), allowNull: false, field: 'integrity_hash' },
    },
    { tableName: 'audit_events', underscored: true, timestamps: false },
  );
}
